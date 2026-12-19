# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **开发者与技术写作者**：在本地编辑项目文档或技术笔记，配合 Git 或网盘自行同步与版本管理。
- **轻量 Markdown 写作者**：寻找免费开源、开箱即用的 Typora 替代品，专注长文与日常文档写作。
- **跨端个人笔记用户**：在桌面端与移动端随时读写本地 `.md` 文件，不依赖云端账号。

## Product Purpose

Nibdown 是一款开源（MIT）、轻量、本地优先（Local-First）的跨平台 Markdown 编辑器，以一套工程覆盖 Windows、macOS、Linux、iOS 与 Android。

它让用户在完全离线、零云端绑定的前提下，于桌面与移动端顺畅读写标准 Markdown 文档及随文本地图片，在所见即所得写作流畅度与原始 Markdown 源码可控性之间取得平衡。

## Positioning

开源免费、轻量纯本地的跨端所见即所得 Markdown 编辑器：零云锁定，磁盘上始终保持标准 `.md` 文件与同级 `./assets/` 相对路径图片，内容完全便携，可自由交由 Git、网盘或任意外部工具管理。

## Operating Context

- **桌面端（Windows / macOS / Linux）**：打开本地文件夹作为工作区（递归扫描 `.md` / `.markdown`，跳过 `.git`、`node_modules` 与隐藏目录），或直接打开单个 Markdown 文件；依赖快捷键、右键/溢出菜单与显式保存流。
- **移动端（iOS / Android）**：启动即具备内置应用沙盒笔记目录，并通过系统文件选择器导入与导出 `.md` 文档；需在移动端安全区与虚拟软键盘弹出场景下持续编辑。
- **核心读写工作流**：在 WYSIWYG（CommonMark、GFM 表格/任务列表、KaTeX 公式、Prism 代码块高亮、CJK 排版优化、Slash 命令菜单、选区工具栏、文内搜索替换）与原始 Markdown 源码模式之间无损切换；粘贴、拖入或选择图片时自动落盘到当前文档同级 `./assets/` 目录，并通过受路径边界约束的 `nibdown-file:` 自定义协议加载预览。

## Capabilities and Constraints

- **已确认核心能力**：
  - 基于 Tauri 2.0 + React 18 + TypeScript + Rust 与统一 `StorageAdapter` 的跨端离线应用壳体。
  - 基于 `zt-react-milkdown` 的 WYSIWYG 与源码双模式无损切换、防抖脏状态追踪、显式原子写入保存、未保存离开拦截与只读文件保护。
  - 桌面端本地文件夹树 + 单文件读写、新建/重命名/删除与最近记录；移动端沙盒笔记管理与系统导入/导出。
  - 同级 `./assets/` 本地图片落盘、相对路径与 `nibdown-file:` 双向映射、路径穿越拦截与 10 MB / 格式校验。
  - 浅色 / 深色 / 跟随系统主题及简体中文（`zh-CN`）/ English（`en-US`）双语在应用壳体与编辑器实例间的实时同步。
- **必须坚守的长期约束**：
  - **严格本地优先与零锁定**：无账号体系、无强制云同步，始终读写标准 `.md` 文件与同级 `./assets/` 相对路径。
  - **技术与兼容底线**：持续复用 `zt-react-milkdown` 编辑器核心；保持对最低平台 WebView（macOS 11+、Linux WebKitGTK 4.1+、iOS 14+、Android API 24+）的样式兼容，维持壳体样式与编辑器样式隔离，以及最小权限主机能力与路径受限安全边界。
- **明确未锁定的开放项（Open Decisions）**：
  - 产品功能边界（如未来是否拓展更多笔记组织或增强能力）暂无硬性排除项，按后续实际需求演进。
  - 品牌文案语调与对外传播声音尚未锁定为硬性约束。

## Brand Commitments

- 保留产品名称 **Nibdown** 与编辑部衬线 N 与钴蓝光标图标形态（`src-tauri/app-icon.svg` 及 `src-tauri/icons/`），配色与主体视觉风格保持同步。
- 简体中文（`zh-CN`）与英文（`en-US`）作为一等公民同步维护，覆盖壳体与编辑器内建界面文本。

## Evidence on Hand

- 仓库现有文档与许可：`README.md`、`LICENSE`（MIT）。
- 现有产品规格：`openspec/specs/` 下的 6 份能力规格（`app-foundation`、`workspace-file-management`、`markdown-editor`、`local-image-assets`、`theme-and-i18n`、`release-automation`）。
- 现有品牌图标：`src-tauri/app-icon.svg`、`src-tauri/app-icon.png` 及 `src-tauri/icons/`。
- **当前空缺（后续严禁编造）**：尚无对外案例研究、用户评价、媒体报道、公开基准测试数据或独立官网素材，任何后续界面与文案均不得虚构此类证明。

## Product Principles

1. **内容主权与零锁定**：坚持纯本地、离线可用与标准 Markdown + 同级 `./assets/` 相对路径存储，确保用户文件随时可脱离本应用自由迁移与版本管理。
2. **双模式一致且可信**：所见即所得与原始源码切换必须无损保真，不静默篡改文档结构或制造虚假未保存状态。
3. **统一响应式跨端体验**：以一套 `web` 响应式界面语言覆盖五端，依据桌面与移动视口及输入方式自然适配导航、工具栏与安全区。
4. **数据安全与稳健优先**：通过原子写入、只读保护、未保存拦截与最小权限路径约束保障本地写作可靠无损。
5. **中英双语同步一致**：新增交互、状态反馈与错误提示均以双语一等公民标准同步落地。
