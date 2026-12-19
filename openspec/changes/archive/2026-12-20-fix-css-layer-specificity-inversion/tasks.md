# Tasks

## 1. 消除级联层 ID 权重并抽离展平辅助模块

- [x] 1.1 修改 `src/styles/theme.css` 的 `@layer base`，将 `html, body, #root` 改为 `html, body, :where(#root)`，并确认未改动其他选择器和主题变量（后续由 2.1 编译真实 `theme.css` 验证步长回归为 `1`）。
- [x] 1.2 新增纯函数 CSS 层展平模块（如 `scripts/flatten-css-layers.ts` 或 `.mjs`），实现：跳过无 `@layer` 输入、收集语句型 `@layer ...;` 声明顺序、仅在 `properties` / `theme` 某层名的全部块 100% 为 `--*` 自定义属性声明时整体抽离并从声明中移除、对剩余 AST 运行 `@csstools/postcss-cascade-layers`、按原始声明顺序（先 `properties` 后 `theme`）将抽离节点插回顶部；在 `vite.config.ts` 的 `flattenCssLayersPlugin` 中接入该函数（保留 `apply: 'build'`、`enforce: 'pre'` 与 `generateBundle` 残留告警兜底），确认模块职责清晰且含简体中文注释。

## 2. 自动化回归测试

- [x] 2.1 新增 Vitest 回归测试（匹配 `vitest.config.ts` 的 `include` 规则），使用项目已安装的 `tailwindcss` 编译真实 `src/styles/theme.css`（包含 `border-dashed`、`px-8` 等典型工具类）并调用 `flattenCssLayers`，断言：无残留 `@layer`；`properties`、`theme` 与 `base`（`*`、`h1`、`table`）均为 `0` 层 `:not(#\#)`；`components`（`.nb-sheet-overlay`）为 `1` 层、`utilities` 为 `2` 层、未分层（`.nb-tab-strip`、`:root` 主题变量）为 `3` 层；`properties` 与 `theme` 规则位于 `utilities` 之前；单条选择器最大 `:not(#\#)` 深度 `<= 3`。
- [x] 2.2 在同一测试文件中补充边界用例，验证：不含 `@layer` 的输入（模拟 `zt-react-milkdown/style.css`）原样透传不增加 `:not(#\#)`；当 `@layer theme`（含同层名拆分多块的场景）中出现非自定义属性声明（如 `color: red`）时触发安全守卫不抽离，正常交由 `postcss-cascade-layers` 处理；运行测试确认全部通过。

## 3. 集成构建与实效验证

- [x] 3.1 执行类型检查与全部相关测试，确认无报错与回归。
- [x] 3.2 执行生产构建并检查 `dist/assets/*.css`：确认无残留 `@layer`、Preflight（`*`、`h1`、`table`）为 `0` 层 `:not(#\#)`、`zt-react-milkdown` 编辑器规则仍保持 `3` 层未被二次加权、CSS 体积及 `:not(#\#)` 总数不高于 `v0.3.1`（且未回退 `44e4d56` 的移动端抽屉性能指标）。
- [x] 3.3 确认 `pnpm preview` 或打包安装后的界面中，Markdown 标题字号/字重、段落间距、引用块左竖线与缩进、代码块边框与内边距、表格边框与内边距以及 `border-dashed` 等 Tailwind 工具类均正常渲染。

## Workflow follow-up

- 实现并验收通过后，使用 `/openspec-archive-change` 同步 delta spec 到 `openspec/specs/app-foundation/spec.md` 并归档本变更。
