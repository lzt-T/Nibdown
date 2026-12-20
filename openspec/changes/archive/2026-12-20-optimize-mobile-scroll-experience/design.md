# Design

## Context

动机与实机测量背景见 [proposal.md](./proposal.md)（Why）。当前代码现状与约束如下：

- `src/styles/theme.css` 的 `@layer base` 内无条件声明了 `* { scrollbar-width: thin; scrollbar-color: ... }` 与 `*::-webkit-scrollbar*`，同时根节点已声明 `color-scheme: light / dark`。构建期 `scripts/flatten-css-layers.mjs` 会展平 `@layer` 并保持 `base` 层为 0 层 `:not(#\#)`。
- `src/stores/documentStore.ts` 将 `activeHeadingIndex` 存在 `DocumentTab` 对象内，`setTabActiveHeading` 会返回新的 `tabs` 数组引用；`EditorWorkspacePage` 在顶层订阅 `tabs` 与 `activeTab` 并透传 `activeHeadingIndex` 给 `SidebarTree` / `MobileDrawer`。
- `src/components/MarkdownEditorPane/index.tsx`（第 319–383 行）与 `src/components/SourceEditor/index.tsx`（第 282–300 行）在挂载期间始终挂接 passive `scroll` 监听并每帧执行 Scroll-Spy。其中 `MarkdownEditorPane` 在同一个 `useEffect` cleanup 里同时调用了 `cancelJumpRef.current?.()`。
- 已有回归约束 `src/components/__tests__/mobileDrawerIsolation.test.tsx`：切换 `mobileDrawerOpen` 时，`EditorWorkspacePage`、`TopBar` 与编辑面板不能产生同步重渲染。

## Goals / Non-Goals

**Goals:**
- 触屏移动端自动使用平台 WebView 原生自动隐藏浮层滚动条，零永久布局宽度占用，同时保留桌面端自定义细滚动条样式与双主题极性。
- 大纲高亮索引更新与 `tabs` 引用解耦，滚动跨标题时工作区壳层、顶栏和编辑面板零重渲染。
- WYSIWYG 与源码编辑器在大纲隐藏时零每帧 Scroll-Spy 计算；大纲重新可见时立即对齐当前阅读位置；移动端点击标题收起抽屉不中断正在执行的跳转动画。

**Non-Goals:**
- 不处理鸿蒙 Anco 容器的 `VOTER_ANCO[60, 60]` 刷新率封顶与低速减速 30fps 节流（系统容器层限制，APK 无权覆盖）。
- 不修改 `zt-react-milkdown` 的 `.tableWrapper` `content-visibility: auto` 规则，也不调整 `MAX_CACHED_EDITORS` 多标签保活策略（当前文档实测未引发掉帧，避免引入切标签闪烁或首屏开销）。
- 不改动 `.nb-tab-strip` 的桌面端横向标签栏隐藏滚动条样式。

## Decisions

### 1. 仅在精细指针桌面环境应用自定义滚动条样式（`src/styles/theme.css`）

- **方案**：在 `@layer base` 内使用 `@media (hover: hover) and (pointer: fine)` 同时包裹 `* { scrollbar-width: thin; scrollbar-color: var(--nb-scrollbar-thumb) transparent; }` 与全部 `*::-webkit-scrollbar*`（含轨道、滑块与 hover 状态）规则。
- **原因**：现代 Android WebView（Chromium 121+）同时识别标准属性 `scrollbar-width` / `scrollbar-color` 与 `::-webkit-scrollbar`。如果只包裹伪元素而漏掉标准属性，移动端仍会退化为非原生经典滚动条。同时包裹两组规则后，触屏移动端可彻底恢复原生浮层自动淡出滚动条，且 `:root[data-theme='light' | 'dark']` 既有的 `color-scheme` 会自动同步深浅配色。
- **构建兼容性**：需在实施阶段通过 `scripts/flatten-css-layers.mjs` 核验 `@media (hover: hover) and (pointer: fine)` 包裹后的产物仍无残留 `@layer`、且 `base` 选择器保持 0 层 `:not(#\#)`。
- **备选方案**：使用 `isMobile` 在 JS 里给 `html` 动态挂 class。未采用，因为纯 CSS 媒体查询无首帧闪烁、不依赖运行时视口判定，且平板外接鼠标等场景自然匹配真实指针能力。

### 2. 将 `activeHeadingByTabId` 从 `tabs` 数组中抽离（`documentStore` + `DocumentOutline`）

- **方案**：
  - 从 `DocumentTab` 类型（`src/types/document.ts`）中移除 `activeHeadingIndex` 字段，或在 `useDocumentStore` 新增独立状态字段 `activeHeadingByTabId: Record<string, number | null>` 作为单一数据源。
  - `setTabActiveHeading(tabId, headingIndex)` 先比对 `state.activeHeadingByTabId[tabId] === headingIndex`，仅在变化时浅拷贝 `activeHeadingByTabId`（`state.tabs` 引用保持不变）。
  - 在 `closeTabs`、`clearDocument` 中清理已移除标签的键；在 `openDocument` 重载非脏文档或重置会话时将对应键置为 `null`。
  - `EditorWorkspacePage` 不再计算和透传 `resolvedActiveHeadingIndex`，改为将 `activeTabId` 传入 `SidebarTree` 与 `MobileDrawer`，再透传给 `DocumentOutline`。
  - `DocumentOutline` 增加可选 prop `activeTabId?: string | null`（保留可选 `activeIndex?: number | null` 以便现有或新增单元测试显式传值）：传入 `activeTabId` 且未显式传入 `activeIndex` 时，组件内部通过细粒度选择器 `useDocumentStore((state) => (activeTabId ? state.activeHeadingByTabId[activeTabId] ?? null : null))` 订阅，并在组件内将越界或 `null` 索引归一化为 `headings.length > 0 ? 0 : null`。
- **备选方案**：在 `EditorWorkspacePage` 中改为细粒度 selector 订阅每个字段、不拆出 `activeHeadingByTabId`。未采用，因为 `EditorWorkspacePage` 本身需要 `tabs`（传给 `DocumentTabBar` / `MobileTabSwitcher` / LRU 缓存队列），只要 `activeHeadingIndex` 仍在 `tabs` 数组元素内，更新高亮就一定会重建 `tabs` 并触发整页重渲染。

### 3. Scroll-Spy 按需激活并拆分跳转取消生命周期（`MarkdownEditorPane` & `SourceEditor`）

- **方案**：在两个编辑器组件内分别进行细粒度订阅：
  ```ts
  const outlineVisible = useWorkspaceStore(
    (state) =>
      state.sidebarTab === 'outline' &&
      (state.isMobile ? state.mobileDrawerOpen : state.sidebarOpen),
  );
  ```
- **保活隔离校验**：`EditorWorkspacePage` 依然不订阅 `mobileDrawerOpen`；移动端在默认的 `sidebarTab === 'files'` 下开关抽屉时，`outlineVisible` 返回值始终为 `false`（`Object.is` 相等，不触发编辑器重渲染），完全满足 `mobileDrawerIsolation.test.tsx` 的既有断言。
- **避坑 1 — WYSIWYG 抽屉关闭中断跳转（`MarkdownEditorPane`）**：当前 Scroll-Spy `useEffect` 在 cleanup 中同时调用了 `cancelJumpRef.current?.()`。一旦加入 `outlineVisible` 依赖，移动端用户点击大纲标题后 `MobileDrawer` 自动关闭，`outlineVisible` 从 `true` 变为 `false`，旧 `useEffect` cleanup 会立刻把刚发起的 `scrollToHeading` 取消掉。因此必须拆为两个独立 `useEffect`：
  1. **跳转中断与卸载 effect（依赖 `[editorKey]`）**：绑定 `wheel` / `touchstart` / `pointerdown` -> `releaseScrollLock`，仅在文档键变更或组件卸载时调用 `cancelJumpRef.current?.()`。
  2. **Scroll-Spy effect（依赖 `[editorKey, headingsCount, isActive, outlineVisible, notifyActiveHeading]`）**：当 `!isActive || !outlineVisible || headingsCount === 0` 时直接返回；否则挂接 passive `scroll` 监听并立即调用一次 `scheduleSync()` 同步当前高亮，cleanup 仅移除 `scroll` 监听并取消 `rafId`，绝不调用 `cancelJumpRef.current?.()`。
- **避坑 2 — 源码编辑器重建 `EditorView`（`SourceEditor`）**：绝不能将 `outlineVisible` 加入创建 `EditorView` 的主 `useEffect` 依赖数组，否则每次开关抽屉/侧栏都会销毁并重建 CodeMirror 实例、丢失光标与撤销栈。改为：
  1. 维护 `outlineVisibleRef` 与 `isActiveRef`；
  2. `cleanupRestore` 结尾的 `syncActiveHeading(view)` 受 `outlineVisibleRef.current` 保护；
  3. 保留主 `useEffect` 内的 `wheel` / `touchstart` 锁释放监听不变，将 `scrollDom` 的 passive `scroll` 监听抽离到独立的 `useEffect([isActive, outlineVisible, headings.length, syncActiveHeading])`，并在开启时立即执行一次 `syncActiveHeading(view)`。

## Risks / Trade-offs

- **[Risk] 用户在大纲关闭时滚动了一段距离，再打开大纲时可能看到旧高亮闪一帧** → Mitigation：Scroll-Spy effect 在 `outlineVisible` 变为 `true` 的同一帧立即调用 `scheduleSync()` / `syncActiveHeading(view)` 校准高亮。
- **[Risk] 移动端用户处于 `outline` 页签时开关抽屉会触发一次编辑面板布尔值变化重渲染** → Mitigation：这是按需挂载 Scroll-Spy 的必要切换（仅切换抽屉瞬间的 1 次轻渲染，且 `MilkdownEditor` / `SourceEditor` 内部实例不重建、不重算 Markdown）；滚动全程以及处于 `files` 页签时均保持零额外重渲染。
- **[Risk] `DocumentTab` 移除 `activeHeadingIndex` 字段可能影响现有测试夹具或外部类型引用** → Mitigation：已在代码库全局检索确认引用仅限于 `documentStore.ts`、`types/document.ts`、`editor-workspace/index.tsx`、`SidebarTree`、`MobileDrawer`、`DocumentOutline` 及 `mobileDrawerIsolation.test.tsx`，无持久化序列化依赖。
- **[Risk] `flattenCssLayers` 在 `@layer base` 内遇到 `@media` 嵌套时需确认不产生异常 `:not(#\#)`** → Mitigation：在 `tasks.md` 中明确包含展平脚本输出的自动化断言验证。
