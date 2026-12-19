# Proposal

## Why

在 `v0.3.1`（commit `44e4d56`）将 `vite.config.ts` 中的 `flattenCssLayersPlugin` 改为按模块单次展平（跳过不含 `@layer` 的第三方样式 `zt-react-milkdown/style.css`）以消除移动端抽屉卡顿后，生产构建出现严重的 CSS 优先级倒挂：开发模式（`pnpm dev`）下插件不启用、原生 `@layer base` 正常生效，但打包安装后的应用里，Tailwind v4 Preflight 全局重置规则压过了 `zt-react-milkdown` 编辑器样式与 `editor-overrides.css`，导致标题字号/字重、段落间距、引用块左边框与缩进、代码块边框与内边距、表格边框与单元格内边距等全部失效。

根因是 `src/styles/theme.css` 的 `@layer base` 中包含 ID 选择器 `#root`（`html, body, #root`），且 Tailwind v4 输出 5 个级联层（`properties`、`theme`、`base`、`components`、`utilities`）；`@csstools/postcss-cascade-layers` 检测到层内最大 ID 权重为 `1` 后将每层步长翻倍为 `2`，导致 `@layer base` 被抬升至 4 层 `:not(#\#)`（如 `*:not(#\#)x4` 为 `(4,0,0)`，`h1..h6:not(#\#)x4` 为 `(4,0,1)`），直接压过保持 3 层 `:not(#\#)` 的编辑器样式与未分层覆写。此前 `v0.3.0` 因整包二次展平把编辑器样式抬到 33 层 `:not(#\#)` 而掩盖了该问题，但也造成 51,831 个 `:not(#\#)` 的性能灾难。

需要在**不回退 `44e4d56` 移动端抽屉性能优化成果**的前提下，从根上确保构建期展平后的基础重置层权重始终不高于第三方未分层样式与工具类。

## What Changes

- 将 `src/styles/theme.css` 的 `@layer base` 中的 `#root` 选择器改为 `:where(#root)`，消除层内 ID 权重导致的级联层步长翻倍。
- 将 CSS 层展平逻辑从 `vite.config.ts` 抽离为可复用的纯函数模块，在展平前先按声明顺序抽离纯自定义属性层（仅当 `properties` / `theme` 层内 100% 为 `--*` 声明时），对其余层执行 `@csstools/postcss-cascade-layers` 单次展平后再将纯变量块以 `0` 层 `:not(#\#)` 插回顶部；保持跳过不含 `@layer` 的第三方样式文件。
- 由此使最终权重层级严格为 `properties(0) < theme(0) < base(0) < components(1) < utilities(2) < unlayered(3)`：Tailwind Preflight 回到 `0` 层 `:not(#\#)`（不再压过编辑器或任何第三方库），且 `theme.css` 自身的 `:not(#\#)` 数量与最高层数比 `v0.3.1` 进一步下降（实测样本总数约降 86%，单条最高从 10 层降至 3 层），完全保留并巩固 `44e4d56` 的移动端抽屉性能收益。
- 新增 Vitest 回归测试，直接编译真实的 `src/styles/theme.css` 并运行展平函数，校验无残留 `@layer`、`properties`/`theme`/`base` 为 `0` 层 `:not(#\#)`、级联顺序正确、最大选择器深度受控以及非纯变量层时的安全回退行为。

## Capabilities

### New Capabilities
- （无）

### Modified Capabilities
- `app-foundation`: 更新 `WebView stylesheet compatibility and editor style isolation` 需求，明确构建期 `@layer` 展平在保持无残留 `@layer` 与不二次处理预展平第三方样式的同时，必须确保基础重置层（Preflight）不压过未分层的编辑器样式与工具类，并严格保留 `properties < theme < base < components < utilities < unlayered` 级联顺序。

## Impact

- 样式文件：`src/styles/theme.css`（仅 `@layer base` 内 `#root` 改为 `:where(#root)`）。
- 构建与工具模块：`vite.config.ts`（接入抽离后的展平辅助函数）、新增独立展平辅助模块（例如 `scripts/flatten-css-layers.ts` 或 `vite/flattenCssLayers.ts`）。
- 测试：新增 Vitest 回归测试文件覆盖真实 `src/styles/theme.css` 编译展平校验与安全回退边界。
- 依赖与运行影响：无新增依赖，不影响 `pnpm dev` 行为，不影响 `src/components/ui/sheet.tsx` 动画与 React 重渲染隔离逻辑。
