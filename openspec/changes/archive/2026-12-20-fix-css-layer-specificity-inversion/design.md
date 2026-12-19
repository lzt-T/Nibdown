# Design

## Context

问题背景与动机见 [proposal.md](./proposal.md)。当前与本设计直接相关的技术状态和约束如下：

- `src/styles/theme.css` 引入 Tailwind v4 与 `tw-animate-css`，其 `@layer base` 内存在 `html, body, #root` 规则（ID 权重 = 1）。
- `@tailwindcss/vite` 编译 `src/styles/theme.css` 后输出 5 个层：顶部声明为 `@layer properties; @layer theme, base, components, utilities;`；其中 `@layer properties { ... }` 和 `@layer theme { ... }` 内的声明 100% 为 `--*` 自定义属性（0 条普通样式属性），且 `@layer properties` 块在源码文本中位于产物末尾，但其**声明顺序**在 `theme` 之前。
- `vite.config.ts` 中的 `flattenCssLayersPlugin` 仅在 `apply: 'build'` 且 `enforce: 'pre'` 时运行，跳过不含 `@layer` 的第三方样式（如 `zt-react-milkdown/style.css`），避免 `44e4d56` 修复前 51,831 个 `:not(#\#)` 的二次展平膨胀。
- `zt-react-milkdown/style.css` 为预展平无 `@layer` 产物，核心选择器（如 `.zt-md-editor`）带有 3 层 `:not(#\#)`；`src/styles/editor-overrides.css` 同样保持 3 层 `:not(#\#)`。
- 移动端抽屉卡顿根治由三部分组成：(1) `sheet.tsx` 纯 GPU 合成 `nb-sheet-*` 动画；(2) `MobileDrawer` / `MobileTabSwitcher` 状态隔离与 memo；(3) 不对第三方编辑器 CSS 执行二次 `:not(#\#)` 展平。本设计必须 100% 保留前两项并进一步优化第三项。

## Goals / Non-Goals

**Goals:**
- 使生产构建展平后的 `src/styles/theme.css` 严格维持 `properties(0) < theme(0) < base(0) < components(1) < utilities(2) < unlayered(3)` 的 `:not(#\#)` 层级顺序。
- 彻底消除 Tailwind Preflight（`*`、`h1..h6`、`table` 等）对 `zt-react-milkdown` 与 `editor-overrides.css` 的优先级倒挂，且不依赖“某层碰巧比 3 小”的脆弱数值巧合。
- 保留并进一步降低 `theme.css` 展平产物的 `:not(#\#)` 选择器总数与最大深度，确保移动端抽屉 Style Recalc 性能不回退（样本实测总数从 807 降至 108，单条最高从 10 层降至 3 层）。
- 建立可独立单测的纯函数展平模块与基于真实 `src/styles/theme.css` 的 Vitest 回归测试。

**Non-Goals:**
- 不修改 `src/components/ui/sheet.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/MobileTabSwitcher/index.tsx` 或 `src/pages/editor-workspace/index.tsx` 中的动画与重渲染隔离逻辑。
- 不修改 `src/styles/editor-overrides.css` 的选择器和变量映射。
- 不为不同平台（如 Windows/Linux vs macOS 11/iOS 14）拆分不同的 CSS 构建策略；统一保持所有平台产物无 `@layer`。
- 不修改 `zt-react-milkdown` 上游包。

## Decisions

### 1. 将 `src/styles/theme.css` 中的 `#root` 改为 `:where(#root)`
- **选择**：在 `src/styles/theme.css` `@layer base` 内将 `html, body, #root` 改为 `html, body, :where(#root)`。
- **理由**：`@csstools/postcss-cascade-layers` 按层内出现过的最大 ID 选择器数量决定每层递增步长（`step = maxId + 1`）。去掉 `#root` 的 ID 权重后，`:where(#root)` 保持完全相同的 DOM 匹配与布局语义，但权重降为 `(0,0,0)`，层步长回到 `1`。
- **替代方案**：仅改 `#root` 为 `:where(#root)` 而不抽离纯变量层（方案 A）——会使 `base` 从 4 层降到 2 层。虽然当前能勉强低于 Milkdown 的 3 层，但仍然脆弱：一旦任何 `@layer` 内再次引入 ID 选择器或遇到低于 2 层的第三方样式，仍会复发倒挂。因此不单独采用。

### 2. 抽离纯自定义属性层并在展平后按声明顺序插回顶部
- **选择**：将层展平逻辑抽离为独立辅助函数 `flattenCssLayers(code, id?)`（建议放在 `scripts/flatten-css-layers.mjs` 或独立 TS 模块并由 `vite.config.ts` 与 Vitest 共用，复用已有 `postcss` 与 `@csstools/postcss-cascade-layers` 依赖），流程如下：
  1. 若源码不含 `@layer`，直接原样返回（跳过预展平第三方 CSS）。
  2. 使用 PostCSS 解析 AST，收集所有无子节点的语句型 `@layer ...;` 声明中的层名顺序（如 `['properties', 'theme', 'base', 'components', 'utilities']`）。
  3. 仅针对目标纯变量层集合（`properties`、`theme`）：检查某个 `@layer` 块内的**全部**声明（`walkDecls`）是否均为自定义属性（`prop.startsWith('--')`）。
     - 若某层名的**所有**块都 100% 为自定义属性（且没有非纯变量块同名冲突）：按声明顺序暂存这些块的子节点，从 AST 中移除这些 `@layer` 块，并从语句型 `@layer ...;` 声明中剔除对应层名（若整条语句被清空则移除该语句）。
     - 若某层名下存在任何非 `--*` 声明（安全守卫）：**不抽离**该层名的任何块，交由 `@csstools/postcss-cascade-layers` 按常规级联规则处理，避免错误降权导致真实样式失效。
  4. 对剩余 AST（`base`、`components`、`utilities` 及未分层规则）运行 `@csstools/postcss-cascade-layers` 单次展平。
  5. 将暂存的纯变量节点按**原始声明层顺序**（先 `properties`，再 `theme`，而非产物中的块出现顺序）以 `0` 层 `:not(#\#)` 插回展平后 AST 的最顶部并输出 CSS。
- **关键坑点与理由**：
  - **不能原地解包 `properties` / `theme` 后再交给 `postcss-cascade-layers`**：原地解包会让插件将它们视作“未分层”规则抬升到 3 层 `:not(#\#)`，反而压死位于 2 层的 `@layer utilities`（例如 `border-dashed`、`translate-x-*` 等依赖 `--tw-*` 变量的原子类会失效）。必须“先抽离 -> 展平剩余 -> 再插回顶部”。
  - **必须按声明顺序而非源码出现顺序插回**：Tailwind v4 产物中 `@layer properties { ... }` 块往往出现在文件末尾，但顶部 `@layer properties; @layer theme, base, components, utilities;` 声明了 `properties` 优先级最低；按声明顺序前置才能保证 `theme` 覆盖 `properties` 兜底值，且两者都不高于 `utilities`。
- **替代方案**：按平台区分是否启用 `flattenCssLayersPlugin`（方案 C）——不仅引入平台构建分叉，而且 macOS 11 / iOS 14 仍需修复同一倒挂问题，因此不采用。

### 3. 通过真实编译 `src/styles/theme.css` 的 Vitest 回归测试锁死不变量
- **选择**：新增 Vitest 测试文件（例如 `scripts/flatten-css-layers.test.ts` 或 `src/styles/__tests__/flattenCssLayers.test.ts`，匹配 `vitest.config.ts` 现有 `include` 规则），使用项目已安装的 `tailwindcss` 编译真实的 `src/styles/theme.css` 与一组典型工具类（含依赖 `--tw-*` 变量的类如 `border-dashed`），再传入 `flattenCssLayers` 校验：
  - 输出中不含任何 `@layer`；
  - `properties`、`theme`、`base`（`*`、`h1`、`table` 等）选择器的 `:not(#\#)` 层数为 `0`；
  - `components`（`.nb-sheet-overlay`）为 `1` 层、`utilities`（如 `.px-8`、`.border-dashed`）为 `2` 层、未分层（`.nb-tab-strip`、`:root` 主题变量）为 `3` 层；
  - `properties` 和 `theme` 的规则出现在 `utilities` 之前（顺序正确）；
  - 最大 `:not(#\#)` 深度 `<= 3`；
  - 不含 `@layer` 的输入原样透传（模拟 `zt-react-milkdown/style.css`）；
  - 安全守卫测试：当 `@layer theme` 中混入非自定义属性（如 `color: red`）时，不会被抽离为 0 层，而是正常交由 `postcss-cascade-layers` 展平。
- **理由**：直接编译真实 `src/styles/theme.css` 能第一时间捕获未来有人误在 `@layer` 中重新引入 `#id` 选择器或变更层声明顺序导致的回归。

## Risks / Trade-offs

- **[Risk] 未来有人在 `src/styles/theme.css` 的 `@layer base`/`components`/`utilities` 中新增 `#id` 选择器，导致层步长再次翻倍** → Mitigation：Vitest 回归测试直接编译真实 `src/styles/theme.css` 并断言 `maxPerSelector <= 3` 且 `base` 为 `0` 层，一旦误加会立刻失败。
- **[Risk] `theme.css` 中若有依赖 `@layer properties` 的 `@supports` 兜底块结构变化，可能导致 `walkDecls` 漏判或误抽离** → Mitigation：抽离条件限定为目标层名白名单（`properties` / `theme`）且层内所有声明均以 `--` 开头，同时测试覆盖真实 `tailwindcss` 编译输出；若出现任何非变量声明则自动安全回退至原生 `postcss-cascade-layers`。
- **[Risk] 抽离纯变量层后，若存在同层名拆分多个 `@layer theme { ... }` 块（其中一个纯变量、一个含非变量）可能导致部分抽离破坏层内顺序** → Mitigation：按层名汇总判定——仅当该层名的**全部**块都满足纯变量条件时才整体抽离，否则该层名全部保留交由 `postcss-cascade-layers` 处理。
- **[Risk] 生产构建 CSS 模块导入方式变化导致 Vite 配置加载异常（Node ESM/TS）** → Mitigation：确保辅助模块使用清晰的导入路径与 `.ts`/`.mjs` 兼容性（Vite 原生支持 TS，Vitest 同样支持 TS），并在验收阶段通过 `typecheck`、单元测试及生产构建产物检查共同验证。
