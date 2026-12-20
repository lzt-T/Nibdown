# Tasks

## 1. 移动端原生自动隐藏滚动条

- [x] 1.1 将 `src/styles/theme.css` 中 `@layer base` 下的 `* { scrollbar-width; scrollbar-color }` 与全部 `*::-webkit-scrollbar*` 规则统一包裹进 `@media (hover: hover) and (pointer: fine)`（保持 `.nb-tab-strip` 与 `:root` 的 `color-scheme` 不变），补充简洁中文注释说明仅限精细指针桌面端生效，并核验 `scripts/flatten-css-layers.mjs` 展平后无残留 `@layer`、且相关 `base` 规则保持 0 层 `:not(#\#)`
- [x] 1.2 为滚动条媒体查询收口补充轻量静态/展平测试，断言 `scrollbar-width`、`scrollbar-color` 与 `::-webkit-scrollbar` 均位于 `@media (hover: hover) and (pointer: fine)` 作用域内且展平结果有效

## 2. 隔离大纲高亮状态避免滚动触发整页重渲染

- [x] 2.1 在 `src/types/document.ts` 与 `src/stores/documentStore.ts` 中将每标签高亮索引从 `DocumentTab.activeHeadingIndex` 迁移至独立的 `activeHeadingByTabId: Record<string, number | null>`：`setTabActiveHeading` 仅在值变化时更新映射且保持 `tabs` 引用不变，并在 `closeTabs`、`clearDocument` 及文档重载/会话重置路径清理或复位对应键值；更新 `src/stores/__tests__/stores.test.ts` 验证 `tabs` 引用稳定性与清理语义
- [x] 2.2 更新 `src/components/DocumentOutline/index.tsx`、`src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx` 与 `src/pages/editor-workspace/index.tsx`：移除 `EditorWorkspacePage` 中 `resolvedActiveHeadingIndex` 的计算与透传，改传 `activeTabId`；`DocumentOutline` 支持通过 `activeTabId` 细粒度订阅 `activeHeadingByTabId`（同时保留可选 `activeIndex` prop 以兼容显式传值测试）并在组件内将 `null`/越界值归一化为 `headings.length > 0 ? 0 : null`
- [x] 2.3 更新 `src/components/__tests__/mobileDrawerIsolation.test.tsx`，验证 `setTabActiveHeading` 更新高亮时工作区壳层、顶栏与编辑面板不产生同步重渲染，且抽屉在默认 `files` 页签下开关时仍完全隔离重渲染

## 3. WYSIWYG 与源码模式 Scroll-Spy 按需激活与跳转安全拆分

- [x] 3.1 重构 `src/components/MarkdownEditorPane/index.tsx`：细粒度订阅 `outlineVisible = sidebarTab === 'outline' && (isMobile ? mobileDrawerOpen : sidebarOpen)`，将原 Scroll-Spy `useEffect` 拆分为 `[editorKey]` 跳转中断/卸载 effect 与 `[editorKey, headingsCount, isActive, outlineVisible, notifyActiveHeading]` 按需 Scroll-Spy effect；大纲隐藏时不挂接 `scroll` 监听，可见时立即触发同步，且 Scroll-Spy cleanup 不得调用 `cancelJumpRef.current?.()`
- [x] 3.2 重构 `src/components/SourceEditor/index.tsx`：细粒度订阅同样的 `outlineVisible` 并维护 `outlineVisibleRef`（严禁加入 `EditorView` 创建 `useEffect` 依赖数组）；将 `view.scrollDOM` 的 passive `scroll` 监听抽离至独立 `useEffect` 按需挂接并在启用时立即同步当前高亮，同时对 `cleanupRestore` 内的 `syncActiveHeading(view)` 增加 `outlineVisibleRef.current` 保护
- [x] 3.3 新增或扩展单元测试验证 `MarkdownEditorPane` 与 `SourceEditor` 在大纲隐藏时滚动不触发 `onActiveHeadingChange` / 高亮位置查询、打开大纲时立即同步高亮、切换 `outlineVisible` 不重建 CodeMirror 实例，以及移动端 `scrollToHeading` 后关闭抽屉不会中断进行中的跳转

## 4. 集成检查与构建回归验证

- [ ] 4.1 确认当前项目包管理器为 `pnpm`，依次运行 `pnpm typecheck`、`pnpm test`、`pnpm build` 全部通过，并检查 `dist/` CSS 产物确认无残留 `@layer`、无 `:not(#\#)` 异常膨胀且滚动条媒体查询完整保留
