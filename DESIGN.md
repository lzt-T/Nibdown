---
name: Nibdown
description: Glazed Ceramic Studio — an airy, modern local-first Markdown workspace where a soft mist-slate tray cradles a lifted glazed porcelain writing sheet with crisp cobalt accents.
colors:
  cobalt-primary: "#2563eb"
  cobalt-hover: "#1d4ed8"
  cobalt-soft: "#e0ecff"
  mist-tray: "#eef2f7"
  porcelain-sheet: "#fcfdfe"
  surface-mist: "#f1f5f9"
  pure-elevated: "#ffffff"
  ink-primary: "#111827"
  slate-secondary: "#4b5563"
  muted-mist: "#6b7280"
  border-subtle: "rgba(15, 23, 42, 0.08)"
  border-strong: "rgba(15, 23, 42, 0.15)"
  danger-light: "#dc2626"
  dark-tray: "#0d1117"
  dark-sheet: "#151b25"
  dark-elevated: "#1d2533"
  dark-ink: "#f1f5f9"
  dark-secondary: "#94a3b8"
  dark-cobalt: "#60a5fa"
  dark-danger: "#f87171"
typography:
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Source Han Sans SC, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Source Han Sans SC, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Source Han Sans SC, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.72
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Source Han Sans SC, sans-serif"
    fontSize: "12.5px"
    fontWeight: 500
    lineHeight: 1.2
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.75
rounded:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "14px"
  sheet: "14px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  tray: "10px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-primary}"
    textColor: "{colors.pure-elevated}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-hover}"
    textColor: "{colors.pure-elevated}"
  button-outline:
    backgroundColor: "{colors.pure-elevated}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.slate-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "30px"
  button-destructive:
    backgroundColor: "{colors.danger-light}"
    textColor: "{colors.pure-elevated}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "32px"
  input-default:
    backgroundColor: "{colors.pure-elevated}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  badge-accent:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  mode-switcher-tab-active:
    backgroundColor: "{colors.pure-elevated}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.xs}"
    padding: "0 10px"
  sidebar-item-active:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-primary}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
---

# Design System: Nibdown

## Overview

**Creative North Star: "Glazed Ceramic Studio"（晴空釉瓷工作室）**

Nibdown 以北欧与日式当代日用陶瓷器及轻盈桌面空间为灵感，构建「轻盈日常笔记感 + 现代桌面软件精致度」并存的操作型（Operate）写作环境，彻底告别旧版的复古暖黄纸色与深松绿。

桌面端以柔和的淡雾蓝灰外层托盘承托左侧无硬边框工作区导航与右侧微抬的瓷白圆角浮页，将视觉重心自然收拢到文档正文；深色模式完整延续同一套「深岩托盘 + 微抬深釉浮页」的空间关系，保证日夜双主题同样通透耐看。内置 `zt-react-milkdown` 编辑器通过精确变量映射去除了独立外框与纯黑底块，无缝融入浮页表面。

**Key Characteristics:**
- **托盘与浮页空间层次**：桌面端淡雾托盘托起带 `10px` 边距、`14px` 圆角与微弱冷影的瓷白编辑单页，兼顾文件浏览的轻松感与正文写作的聚焦感。
- **双主题一致轻盈**：浅色清透洁净、深色温润通透（深岩托盘 + 深釉浮页），绝不退化为生硬死黑控制台。
- **清亮钴蓝克制点缀**：以清亮钴蓝（浅色）与冰钴蓝（深色）作为唯一主强调色，配合柔和天蓝选中胶囊与圆润药丸控件，精致不刺眼。
- **移动端无损适配**：窄屏自动收起外层托盘边距与大圆角，编辑区满幅铺开，同时保留统一的色彩、字体与胶囊交互语言。
- **低版本 WebView 全兼容**：全部壳体色值严格使用 `hex` / `rgba`，确保跨五端一致渲染并与 `zt-react-milkdown` 样式和谐融合。

## Colors

采用 **Restrained（克制单主色）** 策略：以淡雾蓝灰与瓷白/深釉石板中性色建立温柔清晰的层次，主强调色钴蓝仅用于主操作按钮、激活文件胶囊、选中态指示、未保存状态点与焦点环；完整规范值以 frontmatter 与 `src/styles/theme.css` 为准。

### Primary
- **Clear Cobalt / 清亮钴蓝（浅色主色）** (`#2563eb`，悬停 `#1d4ed8`，柔底胶囊 `#e0ecff`，按钮前景 `#ffffff`)：保存主按钮、侧栏当前激活文件胶囊文字、单选选中标记、未保存圆点、文本光标及键盘焦点环。
- **Ice Cobalt / 冰钴蓝（深色主色）** (`#60a5fa`，悬停 `#93c5fd`，柔底胶囊 `rgba(96, 165, 250, 0.16)`，实心按钮前景 `#0d1117`)：深色模式下的对应主色，在深釉浮页与深岩托盘上柔和清晰。

### Neutral
- **浅色模式（Daylight Ceramic）**：**淡雾托盘** (`#eef2f7`) 承托外层与侧栏；**瓷白浮页** (`#fcfdfe`) 作为右侧微抬编辑单页与整合顶栏；**轻雾次表面** (`#f1f5f9`) 用于药丸切换槽与次级徽标；**纯白浮层** (`#ffffff`) 用于弹窗、菜单、Tooltip 与激活滑块；三级文字为 **深墨主文字** (`#111827`)、**温润冷灰次文字** (`#4b5563`) 与 **浅雾弱文字** (`#6b7280`)；冷调微细边采用 `rgba(15, 23, 42, 0.08)` 与 `rgba(15, 23, 42, 0.15)`。
- **深色模式（Night Glaze）**：**深岩托盘** (`#0d1117`) 承托 **深釉浮页** (`#151b25`) 与 **深色浮层** (`#1d2533`)；三级文字为 **霜白主文字** (`#f1f5f9`)、**雾灰次文字** (`#94a3b8`) 与 **弱石板文字** (`#64748b`)；冷调高光微边为 `rgba(241, 245, 249, 0.08)` 与 `rgba(241, 245, 249, 0.16)`。
- **语义警示红**：浅色 `#dc2626`（柔底 `rgba(220, 38, 38, 0.1)`），深色 `#f87171`（柔底 `rgba(248, 113, 113, 0.14)`），仅用于删除确认与错误提示。

### Named Rules
- **The Single-Cobalt Rule.** 清亮钴蓝/冰钴蓝只出现在主保存操作、当前激活文档胶囊、未保存提示与焦点状态中，不在装饰性图标或大面积底色上滥用。
- **The Tray-and-Sheet Pairing Rule.** 无论浅色还是深色，外层托盘始终比浮页画布略沉半阶，保证「托盘托起浮页」的视觉舒适度在双主题下完全成立。

## Typography

**Body & UI Font:** `Inter` 起手的跨平台无衬线及中文字体回退栈（`-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Ubuntu', 'Cantarell', 'Noto Sans', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans SC', 'WenQuanYi Micro Hei', sans-serif`）
**Mono / Metadata Font:** 系统清晰等宽字体栈（原始 Markdown 源码编辑、键盘快捷键 `<kbd>` 提示与代码块）

**Character:** 单一无衬线字体家族贯穿壳体界面，配合紧凑克制的固定字阶（步进比约 `1.125–1.2`）与宽松舒适的行高，中英双语（`zh-CN` / `en-US`）下均保持轻快清晰的阅读与操作节奏。

### Hierarchy
- **Headline** (`600`, `20px`, `1.3`, `-0.02em`): 空态主标题。
- **Title** (`600`, `16px`, `1.375`, `-0.01em`): 模态弹窗标题（浮页顶栏文档名 `13.5px / 600`，父目录副标 `11px / 400`）。
- **Body** (`400`, `14px`, `1.72`): 说明文本与常规正文，写作区域居中约束在 `820px` 舒适行宽内。
- **Label** (`500`, `12px–13px`, `1.2`): 按钮、目录树、药丸模式切换与菜单项（徽标 `11px / 500`）。
- **Mono** (`400`, `14px`, `1.75`): 原始 Markdown 源码视图与等宽快捷键标识（`<kbd>` 为 `10.5px`）。

### Named Rules
- **The Content-First Type Rule.** 壳体 UI 绝不使用展示型衬线或夸张大号字重，让文档自身的标题层级与排版成为画布绝对视觉焦点。

## Layout

围绕「桌面端托盘 + 浮页 / 移动端满幅展开」的响应式结构构建，对齐 `4px` 基准栅格：
- **桌面端托盘与左侧导航**：外层托盘左侧放置 `256px` 可折叠导航，去除与系统标题栏重复的品牌行，改用与右侧浮页严格齐平的两层头部（总高 `92px`）：第一层 `48px`（对齐右侧 `10px 顶距 + 38px 标签栏`）放置无外框 `8px` 紧凑 `文件 | 大纲` 分段切换器；第二层 `44px`（对齐右侧 `44px` 浮页顶栏底线，固定不随列表滚动）在文件态展示工作区名与新建笔记/文件夹快捷按钮（无工作区时展示「最近记录」与打开文件夹快捷入口），在大纲态固定展示「目录」与全部收起/展开按钮，切 Tab 不跳动（不虚设未实现的全局搜索框）。收起侧栏时浮页平滑延展占满托盘宽度。
- **桌面端托盘融合标签栏与浮页**：右侧浮页四周保留 `10px` 托盘边距（侧栏展开时左侧为 `0` 避免双倍留白）。当至少打开 1 篇文档时，浮页正上方托盘区常驻 `38px` 融合标签栏（`DocumentTabBar`）：激活标签采用浮页底色（`bg-sheet`）与上圆角（`10px`）向下无缝衔接浮页并盖住顶边，非激活标签直接落于托盘底色并支持悬停浅雾底、微细竖分隔线、未保存钴蓝圆点、只读锁标、中键关闭、原生拖拽重排、滚轮横滚、右键批量关闭与右侧固定已开文档下拉及 `+` 新建按钮；全部标签关闭回到空态时隐藏标签栏。
- **桌面端浮页一体化顶栏**：浮页顶栏高 `44px`，全栏控件统一 `28px` 高度，采用三栏对称网格（`grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]`）。展示标签栏时省略左侧重复的大号文档名，仅保留导航/文件操作、带轻目录图标且无尾斜杠的父目录路径副标与只读徽标（空态时保留产品名称）；居中放置无外框 `8px` 紧凑 `阅读写作 | 源码` 分段器，右侧精简为快速主题切换、当前标签保存状态与设置齿轮按钮（`Ctrl/Cmd + ,`，未读更新蓝点挂在齿轮右上角；语言与更新项已收敛至设置中心）。
- **移动端窄屏适配**：进入移动端布局时自动移除外层托盘边距与浮页圆角，顶栏（`48px`）与编辑区满幅铺开；不显示横向标签栏，而是将顶栏文档名升级为附带数量角标的可点击按钮，点击打开底部 `Sheet` 已打开文档切换器（`MobileTabSwitcher`），支持切换、关闭与新建笔记；导航收入左侧滑出抽屉，底部收敛为单一「设置」入口行（含版本号与未读更新蓝点）；顶栏右上角溢出菜单精简为导入、导出与设置三项，同时完整遵循 `safe-area-inset-*` 与 `visualViewport` 软键盘避让。

## Elevation & Depth

**Soft Glazed Lifted Sheet（温柔托盘 + 轻抬浮页体系）**：界面分为底层静止托盘 → 中层轻抬编辑浮页 → 顶层脱离文档流的弹层（下拉/右键菜单、弹窗、Tooltip、抽屉、Toast）。阴影偏冷、弥散轻柔，无黑重脏影。

### Shadow Vocabulary
- **Floating Sheet** (`0 2px 10px rgba(15, 23, 42, 0.04), 0 10px 28px rgba(15, 23, 42, 0.05)`；深色 `0 2px 12px rgba(0, 0, 0, 0.28), 0 12px 30px rgba(0, 0, 0, 0.36)`): 桌面端编辑浮页容器。
- **Glaze Small** (`0 1px 2px rgba(15, 23, 42, 0.06)`；深色 `0 1px 2px rgba(0, 0, 0, 0.28)`): 主按钮、描边按钮、Tooltip 与模式切换激活滑块。
- **Glaze Medium** (`0 8px 24px rgba(15, 23, 42, 0.09), 0 2px 6px rgba(15, 23, 42, 0.04)`；深色 `0 10px 28px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.28)`): 下拉/右键菜单、模态对话框、移动端抽屉与 Toast 通知队列。

### Named Rules
- **The Whisper-Shadow Rule.** 浮页与弹层阴影必须极轻、偏冷、弥散自然，绝不允许出现脏灰或高对比黑影破坏纸页的轻盈感。

## Shapes

- **温润圆角梯度**：浮页外框与模态对话框采用柔和圆角（`14px`）；下拉/右键菜单与 Toast 采用中圆角（`10px`）；按钮、输入框、Tooltip、分段切换轨道与目录树选中胶囊采用小中圆角（`8px`）；菜单项、分段切换激活滑块与微图标按钮采用微圆角（`6px`）；状态徽标与未保存状态点采用全圆角（`9999px`）。
- **浏览器表面精修**：文本选中底色使用柔和钴蓝透明层（浅色 `rgba(37, 99, 235, 0.16)` / 深色 `rgba(96, 165, 250, 0.26)`），光标色绑定主强调色，滚动条为 `6px` 半透明冷灰圆端细轨；所有状态过渡控制在 `150–200ms`。

## Components

所有 Radix UI 封装原语均已通过 `React.forwardRef` 完整透传引用，兼容 React 18 下的 `asChild` / `Slot` 嵌套。

### Buttons
- **Shape:** 小中圆角（`8px`），微图标按钮 `icon-xs`（`6px`），按下时轻微回弹（`scale(0.98)`）。
- **Primary:** 清亮钴蓝底 + 纯白字（深色冰钴蓝底 + 深岩字），高 `32px`，水平内边距 `14px`，悬停切深钴蓝并带 `shadow-glaze-sm`。
- **Outline / Secondary / Ghost / Destructive:** 描边按钮采用纯白浮层底与控件描边；次级按钮采用轻雾底；幽灵按钮用于顶栏与侧栏图标操作（`30×30px`）；危险按钮仅在删除与放弃修改确认中使用。

### Chips / Badges
- **Style:** 全圆角胶囊（`9999px`），`11px / 500`，水平内边距 `8px`、垂直 `2px`。
- **State:** `default` 使用柔底天蓝 + 钴蓝字；`secondary` 使用轻雾底 + 次文字（如“只读”徽标）；`destructive` 使用柔红底 + 警示红字。

### Inputs / Fields
- **Style:** 高 `36px`，纯白浮层底，控件描边，`8px` 圆角，水平内边距 `12px`。
- **Focus:** 边框切换为钴蓝并带温和半透明焦点环（`ring-ring/25`）。

### Navigation & Sidebar Tree
- **Style:** 桌面端 `256px` 宽无硬右边框，直接融入托盘底色；去除重复品牌行，采用 `48px` 分段切换层 + `44px` 固定子栏（总高 `92px` 与右侧对齐）；目录项采用 `8px` 圆角，激活文档包裹柔和天蓝胶囊（浅色 `#e0ecff` / 深色 `rgba(96, 165, 250, 0.16)`）与钴蓝加粗文字。
- **Segmented Switchers:** 侧栏 `文件 | 大纲` 与顶栏 `阅读写作 | 源码` 统一采用高 `28px`、无外框 `8px` 圆角半透明轨道（浅色 `rgba(15, 23, 42, 0.055)` / 深色 `rgba(241, 245, 249, 0.07)`），激活项为 `6px` 圆角、带 `shadow-glaze-sm` 的纯白/深浮层滑块。

### Floating Sheet & Embedded Editor
- **Integration:** `.nb-editor-canvas .zt-md` 清除默认外框与背景色，并将 `--zt-bg` / `--zt-surface` / `--zt-elevated` / `--zt-popover` / `--zt-accent` 同步对齐到晴空釉瓷双主题变量，使 WYSIWYG 与源码模式在浮页上平滑切换、无“卡片套卡片”黑块。
- **Source Editor:** 按需懒加载的 CodeMirror 6 源码视图，无外框与聚焦框、仅由 `.cm-scroller` 提供单一滚动条，正文居中约束在 `820px` 最大宽度，具备晴空釉瓷浅/深双主题 Markdown 语法高亮、自动换行、`Tab` 缩进与顶部内建搜索栏（`Ctrl/Cmd+F`）。

### Overlays (Dialogs, Menus, Drawer, Toast)
- **Settings Center (`SettingsDialog`):** 桌面端居中双栏模态弹窗（`700px` 宽、左侧 `184px` 淡雾托盘导航 rail + 右侧纯白浮层内容区，支持 `Ctrl/Cmd + ,` 打开与 `Esc` 关闭）；移动端收口为底部圆角 `Sheet` 配顶部 4 栏紧凑导航并自动隐藏桌面专属项（阅读行宽、清空最近记录、快捷键速查）。开关控件复用晴空釉瓷 `Switch` 原语（钴蓝激活态 + 柔灰微边未激活态 + 纯白圆滑块）。
- **Modal / AlertDialog:** `14px` 圆角、`shadow-glaze-md`、温和冷调遮罩（`rgba(15, 23, 42, 0.34)`），异步操作期间锁定外部点击与 `Escape` 关闭。
- **Dropdown / ContextMenu:** `10px` 圆角、`shadow-glaze-md`、菜单项 `6px` 圆角；单选选中项附柔和天蓝底与钴蓝勾标；桌面端主题菜单关闭时抑制自动拉回焦点，防止 Tooltip 闪烁。
- **Toast (Sonner):** `10px` 圆角、`shadow-glaze-md`，底部居中队列展示并避让移动端安全区与软键盘偏移。

## Do's and Don'ts

### Do:
- **Do** 在桌面端保持「淡雾/深岩托盘 + 圆角瓷白/深釉浮页」的标志性空间关系，让界面始终轻盈舒展。
- **Do** 在移动端窄屏收起外层托盘边距与大圆角，将全部有效宽度还给阅读与写作。
- **Do** 严格只呈现 Nibdown 已真实具备的功能控件（工作区切换、新建/打开、目录树、最近记录、多标签切换/管理、模式切换、保存、主题快捷切换与统一设置中心）。
- **Do** 全部主题 Token 使用 `hex` / `rgba` 定义，保证最低平台 WebView 兼容及与 `zt-react-milkdown` 的无缝融合与隔离。
- **Do** 在 React 18 环境下为所有参与 Radix `asChild` 的 UI 原语保持 `forwardRef` 透传，避免菜单/提示锚点断链。

### Don't:
- **Don't** 回归或混入旧版被否决的复古暖黄纸色（`#faf9f6` / `#f3f1ec`）或深松绿（`#2f5e4e`）。
- **Don't** 在侧边栏或顶栏虚设未实现的假搜索框（如参考视觉稿中的 `Search notes...`）或其他占位装饰功能。
- **Don't** 让嵌入编辑器自带的纯黑/白底外框裸露在浮页上形成「卡片套卡片」。
- **Don't** 将深色模式退化成死板生硬的纯黑 1px 工程控制台，或使用传统直角硬切割分栏、厚重暗阴影与过长阻塞动效。
