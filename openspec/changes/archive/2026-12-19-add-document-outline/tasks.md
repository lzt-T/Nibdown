# Tasks

## 1. 标题解析服务与导航状态底座

- [ ] 1.1 新增 `src/services/markdown/outline.ts`，导出 `OutlineHeading`、`OutlineTreeNode`、`extractMarkdownHeadings(markdown: string)` 与树辅助纯函数（`buildOutlineTreeNodes`、`getCollapseAllIndices`、`resolveVisibleActiveHeadingIndex`），支持 ATX（`H1`–`H6`，含闭合 `#` 剥离）与 Setext（`===` / `---`）标题解析，跳过首部 YAML（`---`）/ TOML（`+++`）Frontmatter 与围栏代码块（```` ``` ```` / `~~~`），清洗行内格式语法，跳过空标题，并为每项输出 0-based `index` 与 1-based `line`（处理 CRLF/CR）；新增 `src/services/markdown/__tests__/outline.test.ts` 覆盖解析规则、同名标题及树折叠/祖先高亮回退场景，运行 `pnpm exec vitest run src/services/markdown/__tests__/outline.test.ts` 通过
- [ ] 1.2 扩展 `src/stores/workspaceStore.ts`（新增临时状态 `sidebarTab: 'files' | 'outline'`、`setSidebarTab` 与 `toggleOutlinePanel`）及 `src/i18n/messages.ts`（同步补齐 `zh-CN` / `en-US` 的 `sidebarTabFiles`、`sidebarTabOutline`、`outlineEmptyTitle`、`outlineEmptyDesc`、`outlineAriaLabel`、`outlineExpandAll`、`outlineCollapseAll`、`outlineExpandSection`、`outlineCollapseSection`），并在 `src/stores/__tests__/stores.test.ts` 中覆盖 `sidebarTab` 与 `toggleOutlinePanel` 状态流转；运行 `pnpm exec vitest run src/stores/__tests__/stores.test.ts` 通过

## 2. 大纲视图组件与侧栏 / 抽屉集成

- [ ] 2.1 新增并完善 `src/components/DocumentOutline/index.tsx`：按 `buildOutlineTreeNodes` 归一化层级缩进，拆分箭头折叠按钮与标题跳转热区（默认全展开），顶部提供智能「全部收起 / 全部展开」按钮（单顶级标题时保留展开），通过 `resolveVisibleActiveHeadingIndex` 处理折叠态 Scroll-Spy 祖先高亮回退，激活项使用 `bg-accent-soft font-medium text-accent-brand` 并执行 `scrollIntoView({ block: 'nearest' })`，无标题时展示简洁双语空态（`ListTree` 图标 + `outlineEmptyTitle` / `outlineEmptyDesc`），运行 `pnpm run typecheck` 通过
- [ ] 2.2 更新 `src/components/SidebarTree/index.tsx` 与 `src/components/MobileDrawer/index.tsx`，复用现有药丸分段控件语言新增「文件 | 大纲」切换（无活动文档时禁用「大纲」；桌面端托盘保留现有工作区/最近记录能力；移动端抽屉点击大纲标题后自动关闭抽屉再触发跳转；透传 `docSessionKey` 作为 `DocumentOutline` 的 `key` 以在切文档时自动重置折叠态），运行 `pnpm run typecheck` 通过

## 3. 双模式跳转、滚动高亮与快捷键联动

- [ ] 3.1 更新 `src/components/MarkdownEditorPane/index.tsx`，通过 `forwardRef` + `useImperativeHandle` 暴露 `EditorNavigationHandle`（`scrollToHeading` 按 0-based 序号定位 `.ProseMirror :is(h1, h2, h3, h4, h5, h6)` 并排除 `pre` / `.zt-md-code-block` 内元素，针对 `content-visibility: auto` 长文档采用长距离瞬移+多帧收敛、短距离平滑滚动+收束校准，全程锁定 Scroll-Spy 并在用户 `wheel`/`touchstart`/`pointerdown` 时提前解除），同时在外层滚动容器上实现 `requestAnimationFrame` 节流的 Scroll-Spy 并通过 `onActiveHeadingChange` 上报当前章节索引，运行 `pnpm run typecheck` 通过
- [ ] 3.2 更新 `src/components/SourceEditor/index.tsx`，通过 `forwardRef` + `useImperativeHandle` 暴露 `EditorNavigationHandle`（`scrollToHeading` 将 1-based `line` 夹紧至文档范围后调用 `EditorView.scrollIntoView(lineInfo.from, { y: 'start', yMargin: 24 })`、移动光标并聚焦，附带短暂编程滚动锁），并在 `view.scrollDOM` 上实现 `requestAnimationFrame` 节流的 Scroll-Spy（通过 `lineBlockAtHeight` 反查顶部行号并匹配最后一个 `line <= topLine` 的标题），运行 `pnpm run typecheck` 通过
- [ ] 3.3 更新 `src/hooks/useKeyboardShortcuts.ts` 新增 `onToggleOutline`（监听无冲突的 `Ctrl/Cmd+Shift+L`），并在 `src/pages/editor-workspace/index.tsx` 串联完整数据流：`useMemo` 计算 `headings`、维护 `activeHeadingIndex`、无活动文档时将 `sidebarTab` 自动回退至 `'files'`、分别持有 WYSIWYG / 源码导航句柄并按当前模式派发跳转、桌面端有活动文档时启用 `Ctrl/Cmd+Shift+L`，运行 `pnpm run typecheck` 通过

## 4. 整体验证与回归检查

- [ ] 4.1 运行全量单元测试 `pnpm test` 与构建校验 `pnpm run build`，确认全部测试通过且无 TypeScript / Vite 构建错误
- [ ] 4.2 对照 `specs/markdown-editor/spec.md` 与 `specs/app-foundation/spec.md` 完成桌面端与移动端验收核对：ATX/Setext 与 Frontmatter/代码块过滤、相对缩进、同名标题精确定位、阅读写作与源码双模式跳转（含超长文档 `content-visibility: auto` 精确定位）、大纲单节点与全部展开/收起及折叠态祖先高亮、切文档折叠态重置、Scroll-Spy 滚动高亮与目录可见性、无标题空态与无文档回退、`Ctrl/Cmd+Shift+L` 切换且不冲突于 `Mod+Shift+O`、移动端点击后自动收起抽屉、浅/深主题与 `zh-CN`/`en-US` 双语一致

## Workflow follow-up

- 待所有实现与验收任务完成后，使用 `/openspec-archive-change` 同步 delta specs 至主规格并归档本变更。
