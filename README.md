# Nibdown

Nibdown 是一款开源、轻量、本地优先（Local-First）的跨平台 Markdown 编辑器，基于 **Tauri 2.0 + React 18 + TypeScript + Rust** 构建，核心所见即所得编辑器基于 [`zt-react-milkdown`](https://github.com/lzt-T/zt-react-milkdown)，一套工程支持 **Windows、macOS、iOS 与 Android**。

## 核心特性

- **所见即所得与源码双模式**：支持 CommonMark、GFM 表格/任务列表、KaTeX 公式、Prism 代码块高亮、CJK 中文排版优化、Slash 命令菜单、选区工具栏与文档内搜索替换（`Ctrl/Cmd+F`），支持无损切换原始 Markdown 源码视图。
- **双端统一本地文件管理**：
  - 桌面端支持打开本地文件夹工作区（递归扫描 `.md`/`.markdown`，自动跳过 `.git`、`node_modules` 与隐藏目录）及单文件读写、新建/重命名/删除与原子写入。
  - 移动端默认内置沙盒笔记目录，并支持通过系统文件选择器导入与导出 `.md` 文档。
- **便携本地图片资产**：粘贴/拖入图片自动落盘到当前文档同级 `assets/` 目录，磁盘保持 `./assets/...` 相对路径，界面通过带严格路径边界校验的 `nibdown-file:` 自定义协议加载预览。
- **主题与双语实时同步**：支持浅色 / 深色 / 跟随系统主题及简体中文（`zh-CN`）/ English（`en-US`）切换，与编辑器实例无刷新同步。

## 架构概览

```text
src/
 ├── pages/editor-workspace/    # 桌面端与移动端共用主页面与流程 Hook
 ├── components/                # TopBar、SidebarTree、MobileDrawer、MarkdownEditorPane、SourceEditor 等
 ├── hooks/                     # 主题同步、快捷键、未保存离开拦截、移动端视口避让
 ├── stores/                    # workspaceStore、documentStore、preferencesStore
 ├── services/
 │    ├── storage/              # StorageAdapter（屏蔽桌面与移动端调用）
 │    └── markdown/             # 图片相对路径 <-> nibdown-file: URI 双向转换
 └── i18n/                      # zh-CN / en-US 双语字典

src-tauri/src/
 ├── state.rs                   # 授权目录边界状态管理
 ├── error.rs                   # 统一结构化错误
 ├── fs/                        # 目录树扫描、合法性校验与原子写入
 ├── protocol/                  # nibdown-file: 协议路径规范化校验与 MIME 响应
 └── commands/                  # 工作区、文档与本地图片落盘命令
```

## 环境要求

- **Node.js** `>= 20` 与 **pnpm** `>= 9`
- **Rust**（`rustup` / `rustc` / `cargo`）
- **Windows**：Visual Studio（使用 C++ 的桌面开发）+ WebView2
- **Android**：Android SDK + Android NDK（推荐 27.x）+ JDK 17/21（如 Android Studio 自带 JBR），且需添加 Rust Android 编译目标：
  ```bash
  rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
  ```
- **macOS / iOS**：macOS + Xcode（iOS 需执行 `pnpm tauri ios init`）

## 本地开发与构建

```bash
# 安装依赖
pnpm install

# 前端类型检查、单元测试与构建
pnpm typecheck
pnpm test
pnpm build

# Rust 后端单元测试
cargo test --manifest-path src-tauri/Cargo.toml

# 启动桌面端开发调试
pnpm tauri dev

# 构建桌面端安装包
pnpm tauri build

# 启动 Android 调试 / 构建 APK
pnpm tauri android dev
pnpm tauri android build --debug --apk
```

## 开源协议

基于 [MIT License](./LICENSE) 开源。
