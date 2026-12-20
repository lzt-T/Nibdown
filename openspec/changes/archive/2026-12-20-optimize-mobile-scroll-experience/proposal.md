# Proposal

## Why

在华为 nova 12（`BLK-AL00`，HarmonyOS `7.0.0.111` Anco 安卓容器）上通过 `SP_daemon` 与 `hitrace` 实机排查发现，滚动发涩的主要上限来自系统层（`VOTER_ANCO[60, 60]` 将容器硬锁在 60Hz，并在低速惯性滑行尾段折半至 30fps），属于操作系统容器限制、超出 APK 可控范围。但代码排查同时确认了两项明确的、低成本可修复的前端体验与性能问题，对原生 120Hz 安卓设备及桌面端超长文档同样有益：

1. **大纲 Scroll-Spy 空转与整页重渲染**：`MarkdownEditorPane` 与 `SourceEditor` 在大纲面板/抽屉完全隐藏时，仍在每次滚动帧执行 Scroll-Spy（WYSIWYG 模式下全量 `querySelectorAll` 并循环调用 `getBoundingClientRect()`）；且 `useDocumentStore.setTabActiveHeading` 在跨标题时直接克隆 `tabs` 数组，导致订阅了 `tabs` 的 `EditorWorkspacePage`（及未 `memo` 的子组件）在滚动过程中整页重渲染。
2. **移动端非原生常驻滚动条**：`src/styles/theme.css` 全局无条件应用 `* { scrollbar-width: thin; scrollbar-color: ... }` 与 `*::-webkit-scrollbar*`，导致触屏移动端 WebView 退化为经典桌面滚动条——停手后不自动隐藏，并永久占用右侧 `6px` 布局宽度，破坏正文左右视觉对称。

## What Changes

- 将 `src/styles/theme.css` 中自定义滚动条规则（标准属性 `scrollbar-width` / `scrollbar-color` 与 `::-webkit-scrollbar*` 伪元素）统一收口至 `@media (hover: hover) and (pointer: fine)` 媒体查询内，使触屏移动端自动回退到平台 WebView 原生浮层自动隐藏滚动条（零常驻宽度占用，并随 `color-scheme` 同步深浅色），同时完整保留桌面端细滚动条外观。
- 将各标签的大纲当前高亮索引从 `DocumentTab` / `tabs` 中抽离为 `useDocumentStore` 独立的 `activeHeadingByTabId: Record<string, number | null>` 映射表，使 `setTabActiveHeading` 不再产生新的 `tabs` 引用、不触发 `EditorWorkspacePage`、`TopBar` 或编辑面板重渲染；由 `DocumentOutline` 按当前 `activeTabId` 细粒度订阅高亮索引。
- 将 `MarkdownEditorPane` 与 `SourceEditor` 的 Scroll-Spy 滚动监听改为按需激活，仅在大纲视图实际可见时（`sidebarTab === 'outline'`，且桌面端 `sidebarOpen` 为真或移动端 `mobileDrawerOpen` 为真）挂接监听并即时同步当前高亮；同时拆分 WYSIWYG 端的跳转取消清理逻辑，确保移动端点击大纲标题后自动关闭抽屉不会中断正在执行的 `scrollToHeading`。
- 补充针对性的单元测试，覆盖 Store 引用稳定性、大纲高亮重渲染隔离、Scroll-Spy 按需运行与抽屉关闭时跳转不被中断，以及桌面端限定滚动条样式的 CSS 规则校验。

## Capabilities

### New Capabilities
- （无）

### Modified Capabilities
- `app-foundation`: 扩展 `Desktop and mobile adaptive layout`，明确触屏移动端视口使用平台原生自动隐藏浮层滚动条，桌面端精细指针环境保留自定义细滚动条样式。
- `markdown-editor`: 扩展 `Document heading outline and quick navigation`，明确 Scroll-Spy 仅在大纲视图可见时执行、可见时即时同步且不中断进行中的标题跳转，并要求滚动引发的大纲高亮更新不重渲染工作区壳层、顶栏或编辑器面板。

## Impact

- 样式：`src/styles/theme.css`（并核验 `scripts/flatten-css-layers.mjs` 展平产物兼容性）。
- 类型与状态：`src/types/document.ts`、`src/stores/documentStore.ts`。
- 组件与页面：`src/pages/editor-workspace/index.tsx`、`src/components/DocumentOutline/index.tsx`、`src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/MarkdownEditorPane/index.tsx`、`src/components/SourceEditor/index.tsx`。
- 测试：`src/stores/__tests__/stores.test.ts`、`src/components/__tests__/mobileDrawerIsolation.test.tsx`，以及新增的大纲 Scroll-Spy / 样式作用域测试。
- 非目标：不包含鸿蒙 Anco 容器 `VOTER_ANCO[60, 60]` / 30fps 减速尾段绕过尝试；不修改 `zt-react-milkdown` 的 `.tableWrapper` `content-visibility: auto` 规则及 `MAX_CACHED_EDITORS` 保活策略。
