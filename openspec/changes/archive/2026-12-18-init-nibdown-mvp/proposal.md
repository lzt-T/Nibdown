# Proposal

## Why

现有的跨平台 Markdown 编辑器（如基于 Electron 的工具）普遍存在安装包体积大、内存占用高且难以用同一套工程覆盖桌面端与移动端（iOS / Android）的问题。**Nibdown** 旨在打造一款开源、轻量、高性能的本地优先（Local-First）跨平台 Markdown 编辑器，基于 **Tauri 2.0 + React + TypeScript + Rust** 构建，直接复用成熟的 `zt-react-milkdown` 编辑器组件，同时依托 Rust 原生层提供安全高效的本地文件管理、原子写入和自定义图片协议支持，一套核心代码覆盖 Windows、macOS、iOS 与 Android。

## What Changes

从零初始化 Nibdown 开源项目并完成首版（MVP）核心能力规划，具体包括：

- **四端跨平台工程与自适应界面外壳**：搭建 Tauri 2.0 + React 18+ + TypeScript + Vite + pnpm 工程骨架，配置最小权限能力边界（Capabilities）及桌面端/移动端响应式布局。
- **双端统一文件与工作区管理**：桌面端支持打开本地文件夹工作区（可折叠文件树）与单文件读写、新建/重命名/删除、原子写入及未保存提醒；移动端默认使用应用文档目录并支持通过系统文件选择器导入/导出 `.md` 文件。
- **所见即所得与源码双模式编辑器**：集成 `zt-react-milkdown` 提供 Typora 风格的所见即所得编辑体验（内置 GFM、KaTeX 公式、Prism 代码高亮、CJK 中文排版优化、Slash 菜单、选区工具栏与文档内搜索替换），并支持一键切换原始 Markdown 源码编辑模式。
- **本地图片资产落盘与自定义协议预览**：将粘贴、拖入或选择的图片由 Rust 侧保存到文档同级 `assets/` 目录，`nibdown-file:` 自定义协议负责受控读取预览，磁盘 `.md` 文件持久化标准便携的相对路径（`./assets/...`）。
- **主题与多语言联动**：支持浅色 / 深色 / 跟随系统主题以及简体中文（`zh-CN`）/ 英文（`en-US`）切换，并实时同步到应用外壳与 `MilkdownEditor` 实例，状态本地持久化。
- **明确不纳入首版（Out of Scope）**：工作区跨文件全文检索、HTML/PDF 导出、云同步（WebDAV / Git / S3）、多窗口管理与插件市场。

## Capabilities

### New Capabilities

- `app-foundation`: 定义 Nibdown 在 Windows、macOS、iOS、Android 四端的工程基础、最小权限安全边界，以及桌面端侧边栏/移动端抽屉与软键盘安全区自适应外壳。
- `workspace-file-management`: 定义桌面端本地工作区文件夹树、单文件打开、文件增删改、原子保存、未保存拦截、最近列表，以及移动端沙盒文档目录与系统选择器导入/导出的统一文件管理能力。
- `markdown-editor`: 定义基于 `zt-react-milkdown` 的所见即所得编辑、WYSIWYG 与源码模式无损切换、保存防抖与快捷键协同、以及只读态保护。
- `local-image-assets`: 定义通过 `imageUpload` 与 Rust 后端实现图片落盘、`./assets/<filename>` 相对路径与 `nibdown-file:` 协议的双向映射，以及自定义 URI 协议的路径遍历防护与权限隔离。
- `theme-and-i18n`: 定义浅色/深色/跟随系统主题切换及 `zh-CN`/`en-US` 语言切换的本地持久化，以及运行时与编辑器组件的同步机制。

### Modified Capabilities

- 无（全新项目初始化，无存量规格变更）。

## Impact

- **代码与目录结构**：新增前端源码目录（`src/`，按 `pages`、`components`、`hooks`、`stores`、`services` 分层，使用 `@/` 路径别名）与 Rust 后端目录（`src-tauri/`），以及开源基础文件（`LICENSE`、`README.md`、`.gitignore`）与包管理配置（`pnpm`）。
- **核心依赖**：前端引入 `react`（`>=18`）、`react-dom`（`>=18`）、`zt-react-milkdown`（`^0.1.44`）、`@tauri-apps/api` 及官方 Tauri 2.0 文件/对话框/原生能力插件；Rust 侧依赖 `tauri`（v2）及相应插件 crate。
- **环境前置条件**：当前本机已就绪 Node.js（v22.18.0）与 pnpm（v12.21.0），尚未安装 Rust 工具链（`rustup` / `rustc` / `cargo`）。进入实施阶段前需先安装 Rust、Windows MSVC C++ 构建工具（桌面端）及 Android NDK/SDK（Android 端）；iOS 与 macOS 构建打包需借助 macOS（Xcode）或 GitHub Actions macOS Runner。
