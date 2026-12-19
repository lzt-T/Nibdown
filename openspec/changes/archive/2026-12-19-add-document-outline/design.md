# Design

## Context

Nibdown 当前采用「晴空釉瓷（Glazed Ceramic Studio）」双栏布局（见 `proposal.md` - Why）：
- 桌面端左侧为 `256px` 固定宽度的可折叠托盘侧栏（`SidebarTree`），右侧为瓷白圆角浮页（整合 `TopBar` 与编辑器画布）；正文区在 `MarkdownEditorPane` 中限宽 `820px` 居中，在 `SourceEditor`（CodeMirror 6）中全幅无框单滚动条渲染。
- 移动端隐藏常驻侧栏，通过 `MobileDrawer`（左侧 `Sheet` 抽屉）承接笔记列表；移动端 `TopBar` 已排列抽屉、新建、文件名、双模式药丸、保存与更多菜单，空间较紧凑。
- `workspaceStore` 管理 `isMobile`、`workspaceRoot`、`fileTree`、`sidebarOpen` 与 `mobileDrawerOpen`；`documentStore` 持有 `activeDoc`、`editorMode`、`currentMarkdown` 与 `docSessionKey`。
- `zt-react-milkdown` 以 `shortcutMode="modShift"` 初始化，其内部快捷键表已占用 `Mod-Shift-P`、`Mod-Shift-1..6`、`Mod-Shift-U`、`Mod-Shift-O`（有序列表）、`Mod-Shift-9`、`Mod-Shift-Q`、`Mod-Shift-E`、`Mod-Shift-C`、`Mod-Shift-T`、`Mod-Shift-F`、`Mod-Shift-B`、`Mod-Shift-I`。因此大纲快捷键必须避开 `Mod-Shift-O`。
- `useKeyboardShortcuts` 目前监听全局 `keydown` 处理 `Ctrl/Cmd+S` 与 `Ctrl/Cmd+O`。

## Goals / Non-Goals

**Goals:**
- 以零新增第三方依赖、零 Rust 后端改动的方式，提供实时、准确、兼容 ATX 与 Setext 的 Markdown 标题解析。
- 在桌面端侧栏与移动端抽屉复用既有药丸分段控件语言，实现「文件 | 大纲」统一交互心智且不挤占顶栏空间。
- 在阅读写作（WYSIWYG）与源码（CodeMirror 6）双模式下均支持准确跳转（含同名标题）与流畅滚动跟随高亮（Scroll-Spy）。
- 提供无冲突桌面端快捷键 `Ctrl/Cmd+Shift+L` 以及完整的 `zh-CN` / `en-US` 双语提示。

**Non-Goals:**
- **不在 v1 引入右侧第三栏或悬浮刻度条**：避免在常规桌面屏（`1280px`–`1440px`）挤压浮页留白，并避免移动端缺少 hover 状态带来的分裂交互。
- **不支持非标题自定义书签 / 锚点**：本变更聚焦标准 Markdown 标题（`H1`–`H6`）结构导航。
- **不引入跨文件全局标题搜索面板（如 `Ctrl+K`）**。
- **不在 v1 提供大纲内关键词过滤框**：保持视觉与实现轻量克制。

## Decisions

### 1. 布局与入口：左侧栏 / 抽屉「文件 | 大纲」切换（方案 A）
- 在 `SidebarTree`（桌面端托盘）与 `MobileDrawer`（移动端抽屉）顶部新增药丸分段切换控件 `文件 | 大纲`，复用 `TopBar` 模式切换的 `bg-segmented-track` / `bg-segmented-active` 视觉令牌。
- 在 `workspaceStore` 中新增临时界面状态 `sidebarTab: 'files' | 'outline'`（默认 `'files'`，不持久化到 `localStorage`），并暴露 `setSidebarTab(tab)` 与 `toggleOutlinePanel()`：
  - `toggleOutlinePanel()`：若侧栏收起或当前在 `'files'`，则展开侧栏并切至 `'outline'`；若侧栏已展开且当前在 `'outline'`，则切回 `'files'`。
- 无活动文档（`activeDoc === null`）时禁用「大纲」切换按钮；若在 `'outline'` 页关闭文档，则自动回退到 `'files'`。
- 移动端在「大纲」视图点击任意标题后，先关闭抽屉再触发跳转定位。
- **备选方案**：右侧独立可折叠大纲栏（可同时看文件树与大纲，但窄桌面屏三栏偏挤）；右侧极简悬浮刻度条（视觉轻，但触屏端无 hover、易遮挡代码块横向滚动条）。综合 Nibdown 的 Typora 替代品定位与双端一致性，选择方案 A。

### 2. 纯前端 Markdown 标题解析（`src/services/markdown/outline.ts`）
- 定义类型 `OutlineHeading`：`{ id: string; index: number; level: 1 | 2 | 3 | 4 | 5 | 6; text: string; line: number }`（`index` 为 0-based 出现序号，`line` 为 1-based 源码行号，`id` 如 `heading-${index}-${line}`）。
- 采用单遍 O(n) 按行状态机解析 `currentMarkdown`（先统一处理 CRLF / CR 换行）：
  - **Frontmatter 跳过**：仅在文档首行识别 YAML（`---` 至闭合 `---` 或 `...`）或 TOML（`+++` 至闭合 `+++`）元数据块，跳过其内部文本。
  - **围栏代码块跳过**：识别 ```` ``` ```` 与 `~~~`（长度 ≥ 3），记录围栏字符与长度，直到匹配闭合围栏前跳过内部全部行，防止把 Shell/Python 注释中的 `#` 误识别为标题。
  - **ATX 标题**：匹配行首最多 3 个空格后的 1–6 个 `#` 加空白/行尾，并去除可选的尾部闭合 `#` 序列。
  - **Setext 标题**：当前非空文本行的下一行匹配 `=+` 或 `-+`（行首最多 3 个空格、无其他字符）且不与列表/分隔线混淆时，分别解析为 `H1` / `H2`。
  - **行内格式清洗**：去除外层图片/链接语法（保留可见文本 / alt）、行内反引号、强调/删除线标记（`**`、`*`、`__`、`~~`）与 HTML 实体简单空白折叠；清洗后为空的标题可跳过或以占位处理（本方案跳过空标题行，避免大纲出现空白按钮）。
- 在同模块新增纯树辅助结构与函数：`OutlineTreeNode`（`{ heading, parentIndex, hasChildren, depth }`）、`buildOutlineTreeNodes(headings)`（单调栈构建父子关系与相对缩进层级）、`getCollapseAllIndices(nodes)`（单顶级根标题且存在更深可折叠父节点时保留根展开、收起下级父章节）与 `resolveVisibleActiveHeadingIndex(activeIndex, nodes, collapsedIndices)`（向上回溯最外层已折叠祖先，供 Scroll-Spy 折叠态高亮回退）。
- **为何用 `index` + `line` 而非 slug 匹配**：同名标题在技术笔记（如多个「示例」「注意」）中非常常见；slug 方案在 CJK 与标点清洗规则上易与编辑器内部产生偏差，而 0-based 序号（对应 WYSIWYG DOM 节点）与 1-based 行号（对应 CodeMirror 文档行）天然精确且零歧义。

### 3. 双模式跳转句柄与 Scroll-Spy 协同
- 在共享类型或模块中定义 `EditorNavigationHandle`：`{ scrollToHeading: (heading: OutlineHeading) => void }`，通过 `forwardRef` + `useImperativeHandle` 暴露给 `EditorWorkspacePage`；同时新增可选回调 `onActiveHeadingChange?: (index: number | null) => void`。
- **WYSIWYG 模式（`MarkdownEditorPane`）**：
  - 查询作用域为 `.ProseMirror :is(h1, h2, h3, h4, h5, h6)`，并过滤位于 `pre` 或 `.zt-md-code-block` 内的元素（防御极端情况下代码块内渲染出的标题标签）。
  - `scrollToHeading(heading)` 按 `heading.index` 取目标元素（做边界保护），针对 `zt-react-milkdown` 对屏外代码块/表格/公式/Frontmatter 启用 `content-visibility: auto` 导致滚动途中文档高度动态展开的问题采用长短距离区分与多帧收敛策略：超过一屏高度的长距离跳转直接设定 `scrollTop` 并进入最多 24 帧的 rAF 实时位置校准（直至连续 2 帧误差 ≤ `2px` 或高度不再变化）；一屏以内的短距离跳转保留 `smooth` 平滑滚动并在停稳后按需补做收敛校准；跳转期间全程锁定 Scroll-Spy 并保留 `180ms` 收束宽限锁，用户主动 `wheel` / `touchstart` / `pointerdown` 或新跳转/切文档时立即取消。
  - Scroll-Spy 在外层滚动容器监听 `scroll`（`requestAnimationFrame` 节流），选取 `rect.top <= containerRect.top + 36` 的最后一个标题索引作为当前激活章节（若尚未滚过任何标题则取 `0` 或 `null`，有标题时建议在顶栏附近回退至首个标题）。
- **源码模式（`SourceEditor`）**：
  - `scrollToHeading(heading)` 将 `heading.line` 夹紧到 `[1, view.state.doc.lines]`，通过 `view.dispatch({ selection: { anchor: lineInfo.from }, effects: EditorView.scrollIntoView(lineInfo.from, { y: 'start', yMargin: 24 }) })` 滚动定位并聚焦编辑器，同样加设短暂编程滚动锁。
  - Scroll-Spy 监听 `view.scrollDOM` 的 `scroll` 事件（`requestAnimationFrame` 节流），使用 `view.lineBlockAtHeight(scrollTop + 24)` 反查当前视口顶部对应的 1-based 行号，二分/顺序匹配 `line <= topLine` 的最后一个标题序号上报。
  - 切换 `editorMode` 或 `docSessionKey` 时，由 `EditorWorkspacePage` 管理 `headings`（`useMemo(() => extractMarkdownHeadings(currentMarkdown), [currentMarkdown])`）与 `activeHeadingIndex`。

### 4. 大纲组件（`src/components/DocumentOutline/index.tsx`）
- 基于 `buildOutlineTreeNodes(headings)` 构建层级与相对缩进（`6 + node.depth * 12px`），确保即使文档全文从 `H2` 开始也能顶格对齐。
- 拆分点击热区：有子标题的节点左侧渲染 `ChevronDown` / `ChevronRight` 折叠按钮（仅切换展开/收起，默认全展开），右侧标题文字按钮始终触发正文跳转。
- 存在可折叠章节时在列表顶部提供轻量标题栏与一键「全部收起 / 全部展开」图标按钮（`ChevronsDownUp` / `ChevronsUpDown`），使用 `getCollapseAllIndices(nodes)` 智能保留单顶级 `H1` 展开。
- 通过 `resolveVisibleActiveHeadingIndex` 将折叠子树内的 Scroll-Spy 激活索引回退到最近可见的已折叠父标题，避免强行弹开用户已收起的章节；激活项沿用 `bg-accent-soft font-medium text-accent-brand` 并调用 `scrollIntoView({ block: 'nearest' })`。
- 调用方通过 `key={docSessionKey}` 挂载 `DocumentOutline`，切换文档时自动重置折叠状态，无需额外 `useEffect`。
- 文档无标题时渲染居中的轻量空态（使用 `ListTree` 图标 + 简洁双语文案 `outlineEmptyTitle` / `outlineEmptyDesc`）。

### 5. 无冲突桌面快捷键（`src/hooks/useKeyboardShortcuts.ts`）
- 新增 `onToggleOutline?: () => void`，监听 `(event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'l'`：
  - 仅在桌面端且存在活动文档时触发（由 `EditorWorkspacePage` 控制），并调用 `event.preventDefault()`。
  - 避开 `zt-react-milkdown` `modShift` 模式的全部格式化快捷键（尤其是 `Mod-Shift-O` 有序列表），同时不冲突于 CodeMirror 的 `Mod-L`（无 Shift）。
- 原有 `Ctrl/Cmd+S`、`Ctrl/Cmd+O` 逻辑保持不变（仍要求 `!event.shiftKey`）。

### 6. 双语词条（`src/i18n/messages.ts`）
- 同步在 `zh-CN` 与 `en-US` 中新增：
  - `sidebarTabFiles`：`文件` / `Files`
  - `sidebarTabOutline`：`大纲` / `Outline`
  - `outlineEmptyTitle`：`暂无标题` / `No Headings`
  - `outlineEmptyDesc`：`使用 # 添加标题后，这里会自动生成目录。` / `Add headings with # to build an outline automatically.`
  - `outlineAriaLabel`：`文档大纲` / `Document outline`
  - `outlineExpandAll`：`全部展开` / `Expand All`
  - `outlineCollapseAll`：`全部收起` / `Collapse All`
  - `outlineExpandSection`：`展开子标题` / `Expand section`
  - `outlineCollapseSection`：`收起子标题` / `Collapse section`

## Risks / Trade-offs

- **[Risk] 80ms 防抖窗口内 WYSIWYG DOM 标题数量与 `currentMarkdown` 瞬时不一致** → **Mitigation**: `scrollToHeading` 与 Scroll-Spy 均对数组越界做安全保护，跳过缺失节点并在下次内容同步后自动对齐。
- **[Risk] 文档内直接书写原生 HTML `<h1>` 标签导致序号与 Markdown 标题错位** → **Mitigation**: 绝大多数 Markdown 笔记使用 `#` / Setext 标题；DOM 选择器已排除代码块内的伪标题，若未来确有混合 HTML 标题需求再演进为基于 ProseMirror 节点位置的精确映射。
- **[Risk] 平滑滚动途中触发 Scroll-Spy 导致高亮项连续跳动** → **Mitigation**: 点击跳转后启用约 `400ms` 的编程滚动锁定，并在用户触发 `wheel` / `touchstart` 时提前解除。
- **[Risk] 大文件每次编辑触发 `useMemo` 重新解析** → **Mitigation**: 单遍行扫描解析为 O(n) 轻量字符串处理，不引入额外 AST 解析库；常规及万行级笔记均可毫秒内完成。

## Migration Plan

- 本变更为纯前端增量特性，不涉及 `localStorage` 结构升级、磁盘 `.md` 格式变更或 Rust 后端改动。
- 回滚策略：移除大纲组件、解析模块与快捷键接线即可无损恢复原状。
