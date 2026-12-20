# Proposal

## Why

桌面端窗口在分屏或拉窄后会出现严重的布局挤压、顶栏文字与图标双向重叠以及代码块内容被裁成窄条的问题。根因由四处约束叠加导致：(1) `src-tauri/tauri.conf.json` 允许桌面窗口缩至 `minWidth: 360`，而后端 `is_mobile` 仅依据编译期平台宏判定，桌面端窄窗不会切换为移动布局；(2) `SidebarTree` 固定 `w-[256px] shrink-0` 内联占位，在展开侧边栏时总宽低于约 `710px–750px` 就会将右侧浮页挤到难以承载顶栏与正文；(3) 桌面 `TopBar` 采用对称三列网格 `grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]` 且左右列未限制溢出，缩窄后左列向右、右列向左双向穿透并在中间「阅读写作 | 源码」切换器上重叠；(4) `MarkdownEditorPane` 与 `SourceEditor` 在桌面端始终保留 `px-8`（左右各 `32px`）大留白，叠加热编辑区内边距后在窄浮页中几乎没有可用代码行宽。

## What Changes

- 将 `src-tauri/tauri.conf.json` 中桌面窗口最小宽度 `minWidth` 由 `360` 调整为 `480`（保留 `minHeight: 540`），确保多标签、顶栏与正文具备基本的桌面可读性，同时兼容半屏与三分屏场景。
- 严格解耦「平台能力 `isMobile`」与「桌面视口宽度」：新增桌面窄窗断点监听（`< 768px`），不修改 `isMobile` 语义，从而在窄窗下完整保留桌面端文件夹工作区、树右键菜单、文档标签栏与键盘快捷键。
- 桌面窄窗（`< 768px`）下将 `SidebarTree` 从内联占流切换为左侧浮层抽屉（复用现有 `Sheet` / `SheetContent`）：窗口由宽变窄跨过 `768px` 时自动收起侧边栏，展开时以浮层覆盖正文，点击文件/大纲标题、遮罩或按 `Escape` 自动关闭；拉回宽屏后恢复此前宽屏侧栏展开状态。
- 桌面 `TopBar` 与 `SaveControl` 改为基于 `<header>` 实际宽度的渐进降级（使用 `ResizeObserver`，不依赖 CSS `@container`，兼容 macOS 11+ / WebKitGTK 4.1+ / iOS 14+ / Android API 24+）：
  - 宽态（`>= 620px`）：保持现有对称三列居中模式切换器与父目录路径；
  - 中态（`440px–619px`）：切换为 `flex justify-between`，隐藏次要的父目录路径 `docParentLabel`（保留只读徽标与操作按钮）；
  - 紧凑态（`< 440px`）：将「打开文件夹 / 打开文件 / 新建笔记 / 主题切换」收入 `···` 溢出菜单，`SaveControl` 切换为仅图标的紧凑形态，主栏仅保留侧栏切换、模式切换器、保存控件、溢出菜单与设置按钮（保留更新提示点），确保任意允许宽度下均不重叠、不裁切。
- 桌面窄窗（`< 768px`）下收紧编辑器外层水平与顶部留白：覆盖 `MarkdownEditorPane`（`px-3.5 pt-3 md:px-8 md:pt-6`）与 `SourceEditor`（窄视口媒体查询收紧 `padding`）。
- 新增桌面窄窗布局与顶栏宽度降级相关的单元/组件测试。

## Capabilities

### New Capabilities
- （无）

### Modified Capabilities
- `app-foundation`: 扩展 `Desktop and mobile adaptive layout` 需求，补充桌面窗口最小宽度 `480px`、桌面窄窗侧边栏浮层抽屉行为、基于浮页实际宽度的桌面顶栏三级响应式降级，以及窄窗下编辑器水平留白收紧。

## Impact

- 桌面窗口配置：`src-tauri/tauri.conf.json`。
- 工作区与布局组件：`src/pages/editor-workspace/index.tsx`、`src/components/SidebarTree/index.tsx`、`src/components/TopBar/index.tsx`、`src/components/TopBar/SaveControl.tsx`、`src/components/MarkdownEditorPane/index.tsx`、`src/components/SourceEditor/theme.ts`。
- 新增 Hook：`src/hooks/useDesktopNarrowViewport.ts`（监听 `< 768px` 桌面窄窗断点）。
- 测试：新增桌面窄窗侧栏抽屉与 `TopBar` 响应式档位单元测试，不引入新依赖。
