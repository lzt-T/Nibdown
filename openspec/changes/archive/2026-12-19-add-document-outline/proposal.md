# Proposal

## Why

目前 Nibdown 在阅读和编辑长 Markdown 笔记（如技术文档、学习笔记）时仅依赖滚动条和 `Ctrl/Cmd+F` 文内搜索，缺少按章节结构快速浏览并直达指定标题的能力。为贴合 Nibdown 轻量 Typora 替代品定位与「晴空釉瓷」双栏布局，需要引入按文档标题自动生成、支持桌面端与移动端以及阅读写作 / 源码双模式联动的文档大纲导航。

## What Changes

- **纯前端 Markdown 标题解析**：实时从活动文档的 `currentMarkdown` 解析 `H1`–`H6` 标题（支持 ATX `#` 与 Setext `===` / `---`），自动跳过 YAML / TOML Frontmatter 与围栏代码块（```` ``` ```` / `~~~`）中的 `#` 文本，清洗行内格式语法，按文档实际最浅标题层级归一化缩进，并通过 0-based 出现序号与 1-based 源码行号唯一定位同名标题。
- **统一左侧栏 / 抽屉「文件 | 大纲」切换**：在桌面端左侧托盘（`SidebarTree`）与移动端滑出抽屉（`MobileDrawer`）复用现有药丸分段控件视觉语言，新增「文件 | 大纲」切换，保持双栏留白且不挤占移动端顶栏。未打开文档时禁用「大纲」并在关闭文档后自动回退至「文件」；文档无标题时显示简洁空态；支持按节点展开/收起子标题、智能「全部收起 / 全部展开」（单顶级标题时保留其展开并收起下级父章节）、折叠态 Scroll-Spy 回退高亮最近可见父标题以及切文档自动重置；移动端点击目录项后自动收起抽屉并定位。
- **阅读写作 / 源码双模式跳转与滚动跟随（Scroll-Spy）**：WYSIWYG 模式（`MarkdownEditorPane`）按 0-based 标题序号匹配 `.ProseMirror` 内对应 `h1`–`h6` 元素并结合 `content-visibility: auto` 多帧收敛精确定位（长距离直接瞬移收敛、短距离平滑滚动后二次校准）；源码模式（`SourceEditor`）按 1-based 行号滚入视口并定位光标；双模式在滚动正文时均通过柔和天蓝胶囊实时高亮当前章节。
- **无冲突快捷键与中英双语同步**：桌面端新增 `Ctrl/Cmd+Shift+L` 快捷键（显式避开 `zt-react-milkdown` 在 `modShift` 模式下已占用的 `Mod+Shift+O` 有序列表快捷键），一键展开侧栏并切换「大纲 / 文件」；在 `src/i18n/messages.ts` 同步补齐 `zh-CN` / `en-US` 双语词条。

## Capabilities

### New Capabilities

（无新增独立能力）

### Modified Capabilities

- `markdown-editor`: 新增 `Document heading outline and quick navigation`，覆盖标题解析（忽略 Frontmatter 与围栏代码块、相对缩进与同名标题区分）、阅读写作与源码双模式跳转、滚动跟随高亮、无标题空态与无冲突桌面端快捷键 `Ctrl/Cmd+Shift+L`。
- `app-foundation`: 更新 `Desktop and mobile adaptive layout`，在桌面端侧边栏与移动端抽屉中加入「文件 | 大纲」药丸分段切换，并保持双栏留白与移动端点击大纲后自动收起抽屉的交互闭环。

## Impact

- **新增**：`src/services/markdown/outline.ts`、`src/services/markdown/__tests__/outline.test.ts`、`src/components/DocumentOutline/index.tsx`。
- **修改**：`src/stores/workspaceStore.ts`、`src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/MarkdownEditorPane/index.tsx`、`src/components/SourceEditor/index.tsx`、`src/hooks/useKeyboardShortcuts.ts`、`src/pages/editor-workspace/index.tsx`、`src/i18n/messages.ts` 及 `src/stores/__tests__/stores.test.ts`。
- **后端与依赖**：**无 Rust 后端改动，无新增第三方依赖**。
