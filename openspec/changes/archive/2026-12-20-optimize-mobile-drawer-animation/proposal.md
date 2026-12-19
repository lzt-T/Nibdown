# Proposal

## Why

Android 移动端录屏实测表明，`MobileDrawer` 打开时存在约 97ms 的首帧停顿，250ms 滑入过程中帧间隔退化至 30–36ms（~28–30fps），关闭时更是跳至 33–64ms（~15–30fps）。根因由三部分叠加造成：(1) `SheetContent` 与全屏 `SheetOverlay` 依赖 `tw-animate-css` 的通用变量关键帧，受 `zt-react-milkdown/style.css` 同名 `@keyframes enter/exit` 中的 `filter: blur(0)` 污染，且 `SheetContent` 混用 `transition`、双层大半径阴影并导致遮罩与抽屉时长不同步；(2) `vite.config.ts` 的 `flattenCssLayersPlugin` 在 `generateBundle` 阶段对合并后的全量 CSS（含已展平的 `zt-react-milkdown/style.css` 及 `theme.css` 手写的 5 层 `:not(#\#)`）二次运行 `postcss-cascade-layers`，导致构建产物生成 51,831 个 `:not(#\#)`（单条最高 35 层），放大了 Radix 打开时 `react-remove-scroll` 注入样式所触发的全页 Style Recalc 开销；(3) `EditorWorkspacePage` 在顶层订阅 `mobileDrawerOpen`，开关抽屉时整页及未 memo 的 `TopBar`、`MarkdownEditorPane` 同步重渲染。

## What Changes

- 将 `src/components/ui/sheet.tsx`（四向 `SheetContent` 与 `SheetOverlay`）迁移为专用纯 GPU 合成 `@keyframes`（仅 `transform: translate3d(...)` 与 `opacity`，完全脱离全局 `enter`/`exit` 与 `filter`），移除冲突的 `transition`，统一遮罩与抽屉时长及缓动曲线，补充 `will-change` 与 `contain: layout paint style`，优化移动端阴影开销并在触摸场景抑制不必要的自动聚焦抖动（保留 Radix `Dialog` 无障碍语义，同步覆盖 `MobileDrawer` 与 `MobileTabSwitcher`）。
- 重构 `vite.config.ts` 中的 `flattenCssLayersPlugin`，改为仅展平仍含 `@layer` 的自身源码样式模块（跳过无 `@layer` 的第三方样式如 `zt-react-milkdown/style.css`），并将 `src/styles/theme.css` 中针对 `.zt-md` 的覆写拆分至独立未分层样式文件 `src/styles/editor-overrides.css`，彻底消除二次展平导致的 `:not(#\#)` 爆炸，同时保留最低支持 WebView 兼容性与无残留 `@layer` 保证。
- 将 `mobileDrawerOpen`（及 `mobileTabSwitcherOpen`）的状态订阅与抽屉渲染从 `EditorWorkspacePage` 隔离，并对编辑器渲染槽位与回调进行稳定化，消除抽屉开关时对 `TopBar` 与 `MarkdownEditorPane` 的整页重渲染。
- 新增或补充构建产物 CSS 校验及抽屉行为相关测试，验证产物无 `@layer`、无二次展平导致的 `:not(#\#)` 膨胀、且 `Sheet` 动画不依赖 `filter`。

## Capabilities

### New Capabilities
- （无）

### Modified Capabilities
- `app-foundation`: 增强 `Accessible overlay behavior and notification queue` 对移动端抽屉纯合成动画、时长同步与无编辑区重渲染的要求，以及 `WebView stylesheet compatibility and editor style isolation` 对构建期单次 `@layer` 展平、避免第三方编辑器样式二次选择器加权的要求。

## Impact

- 样式与构建：`src/styles/theme.css`、新增 `src/styles/editor-overrides.css`、`vite.config.ts`。
- 壳层与组件：`src/components/ui/sheet.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/MobileTabSwitcher/index.tsx`、`src/pages/editor-workspace/index.tsx`、`src/components/MarkdownEditorPane/index.tsx`。
- 跨仓联动：本变更独立于 `zt-react-milkdown` 仓库的 `isolate-package-css-animations` 变更，无需等待库发版即可在 Nibdown 侧立即生效；后续库发版升级后双端收益叠加。
