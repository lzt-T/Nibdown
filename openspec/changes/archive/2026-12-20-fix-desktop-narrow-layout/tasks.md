# Tasks

## 1. 桌面窗口最小宽度与窄窗断点监听

- [x] 1.1 将 `src-tauri/tauri.conf.json` 中 `app.windows[0].minWidth` 从 `360` 调整为 `480`（保留 `minHeight: 540`），并通过 JSON 校验确认 `is_mobile` 语义未被修改。
- [x] 1.2 新增 `src/hooks/useDesktopNarrowViewport.ts`，基于 `matchMedia('(max-width: 767px)')` 监听桌面窄窗状态（`isMobile` 为 `true` 时直接返回 `false`），并补充单元测试验证宽/窄切换及 `isMobile` 下恒为 `false`。

## 2. 桌面窄窗侧边栏浮层抽屉化

- [x] 2.1 为 `src/components/SidebarTree/index.tsx` 增加 `overlay?: boolean` 与 `onCloseOverlay?: () => void` 支持：浮层模式复用现有 `Sheet` / `SheetContent`（`side="left"`）与 `SheetTitle` 渲染完整桌面文件树、右键菜单及大纲；选中文件或大纲标题时关闭浮层，触发文件操作弹窗时先关闭浮层并延迟至下一宏任务开启以规避 Radix 嵌套锁定。
- [x] 2.2 在 `src/pages/editor-workspace/index.tsx` 接入 `useDesktopNarrowViewport(isMobile)`：通过 ref 记住进入窄窗前的 `sidebarOpen` 状态，宽转窄时自动收起、窄转宽时恢复原偏好；窄窗下向 `SidebarTree` 传入 `overlay` 并将右侧编辑托盘容器内边距统一为 `p-2.5`。
- [ ] 2.3 新增窄窗桌面侧边栏抽屉交互测试，验证自动折叠与宽屏恢复、点击文件/大纲标题自动关闭以及 `Escape`/遮罩关闭行为，运行对应 `vitest` 用例通过。

## 3. 桌面顶栏自适应宽度分级

- [x] 3.1 为 `src/components/TopBar/SaveControl.tsx` 新增 `compact?: boolean` 属性，在紧凑态下仅渲染图标（保留自动保存/手动保存/失败重试状态、无障碍 `aria-label` 与下拉菜单），确认现有桌面调用默认行为不变。
- [x] 3.2 重构 `src/components/TopBar/index.tsx` 桌面分支，通过 `useLayoutEffect` 初始测量 + `ResizeObserver`（无支持时回退 `'wide'`）实现 `'wide' (>= 620px)` / `'medium' (440px–619px)` / `'compact' (< 440px)` 三档布局：宽态保持对称三列与父目录路径；中态改用 `flex justify-between` 并隐藏 `docParentLabel`（保留只读徽标）；紧凑态将打开文件夹、打开文件、新建笔记及主题选择收进 `···` 溢出 `DropdownMenu` 并启用 `SaveControl` 紧凑形态，保留更新提示点。
- [ ] 3.3 新增 `TopBar` 三档响应式降级组件测试，覆盖 `wide` / `medium` / `compact` 的元素显隐、`···` 溢出菜单操作以及中英文文案下的关键按钮可达性，运行对应 `vitest` 用例通过。

## 4. 窄窗正文与源码编辑器留白适配

- [x] 4.1 调整 `src/components/MarkdownEditorPane/index.tsx` 桌面分支外层容器为 `px-3.5 pt-3 md:px-8 md:pt-6`，确保 `< 768px` 时释放左右水平留白且不改变宽屏或移动端样式。
- [x] 4.2 在 `src/components/SourceEditor/theme.ts` 桌面主题中补充 `@media (max-width: 767px)` 规则，将 `.cm-content` 的 `padding` 收紧为 `12px 14px 40px`、`.cm-gutters` 的上下 `padding` 收紧为 `12px` / `40px`，避免窗口拖拽跨断点时重建 CodeMirror 实例。

## 5. 集成验证

- [ ] 5.1 执行 `pnpm typecheck` 与 `pnpm test`，确认类型检查与全部现有及新增测试通过。
- [ ] 5.2 在桌面端实测或通过预览确认窗口缩至 `480px`、`640px`、`767px`、`820px`（展开侧栏）等关键宽度及 `zh-CN` / `en-US` 双语下，顶栏无重叠裁切、窄窗侧栏浮层可正常开闭、代码块与正文留白合理。
