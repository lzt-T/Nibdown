# Nibdown

Nibdown 是一款开源、轻量、本地优先（Local-First）的跨平台 Markdown 编辑器，基于 **Tauri 2.0 + React 18 + TypeScript + Rust** 构建，核心所见即所得编辑器基于 [`zt-react-milkdown`](https://github.com/lzt-T/zt-react-milkdown)，一套工程支持 **Windows、macOS、Linux、iOS 与 Android**。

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
- **Linux**（推荐 Ubuntu 22.04 以获得更好的 glibc 兼容性）：
  ```bash
  sudo apt-get update
  sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf
  ```
  - Fedora：需安装 `webkit2gtk4.1-devel`、`libappindicator-gtk3-devel`、`librsvg2-devel`、`patchelf` 等对应开发包
  - Arch Linux：需安装 `webkit2gtk-4.1`、`libappindicator-gtk3`、`librsvg`、`patchelf` 等对应包
  - Wayland + NVIDIA 显卡下若遇 WebKitGTK 4.1 白屏或渲染异常，可在启动前设置环境变量排查：
    ```bash
    WEBKIT_DISABLE_DMABUF_RENDERER=1 nibdown
    ```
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

# 构建桌面端安装包（Windows: .exe/.msi，macOS: .dmg，Linux: .AppImage/.deb/.rpm）
pnpm tauri build

# Linux 仅构建 .deb 安装包
pnpm tauri build --bundles deb

# 启动 Android 调试 / 构建 APK
pnpm tauri android dev
pnpm tauri android build --debug --apk
```

## 版本发布与自动打包

推送语义化版本标签（`v*.*.*`，支持如 `v0.2.0-beta.1` 的预发布标签）时，GitHub Actions（[`.github/workflows/release.yml`](./.github/workflows/release.yml)）会自动并行构建 **Windows x64**、**macOS（Apple Silicon & Intel）**、**Linux x64（Ubuntu 22.04）** 与 **Android 已签名 Universal Release APK**，构建期间暂存至同一条 **Draft GitHub Release**，全部平台产物及更新清单上传完毕后自动正式发布（正式版标记为 Latest，预发布版保持 Pre-release）。若构建失败会保留为 Draft Release，也支持通过 `workflow_dispatch` 传入已有 tag 手动重跑（幂等复用 Draft Release 并覆盖同名资产；已正式发布的 tag 仍拒绝覆盖）。

### 首次配置 Android 签名 Secrets

在 GitHub 仓库的 **Settings -> Secrets and variables -> Actions** 中配置以下 4 个 Secrets（缺失任一项时发布工作流会在准备阶段快速失败）：

1. 本地生成正式签名密钥（**请务必离线安全备份 `.keystore` 与密码，切勿提交到 Git 仓库；丢失后用户将无法覆盖升级旧版本**）：
   ```bash
   keytool -genkey -v -keystore nibdown-release.keystore -alias nibdown -keyalg RSA -keysize 2048 -validity 10000
   ```
2. 将 keystore 编码为单行 Base64：
   - **macOS / Linux**：`base64 -w 0 nibdown-release.keystore`（macOS 可用 `base64 -i nibdown-release.keystore | tr -d '\n'`）
   - **Windows PowerShell**：`[Convert]::ToBase64String([IO.File]::ReadAllBytes("nibdown-release.keystore"))`
3. 添加 GitHub Secrets：
   - `ANDROID_KEYSTORE_BASE64`：上一步生成的单行 Base64 字符串
   - `ANDROID_KEYSTORE_PASSWORD`：keystore 密码
   - `ANDROID_KEY_ALIAS`：密钥别名（上例为 `nibdown`）
   - `ANDROID_KEY_PASSWORD`：密钥密码

> 本地开发未设置上述环境变量时，`src-tauri/gen/android/app/build.gradle.kts` 会自动跳过 Release 签名配置，不影响本地 debug 构建。

### 首次配置桌面端自动更新签名 Secrets

在 GitHub 仓库的 **Settings -> Secrets and variables -> Actions** 中配置桌面端更新验签所需的 Ed25519 密钥（缺失 `TAURI_SIGNING_PRIVATE_KEY` 时发布工作流会在准备阶段快速失败）：

1. 本地生成 Tauri updater 签名密钥对（**请务必离线安全备份私钥与密码，切勿提交私钥到 Git 仓库；私钥丢失后已安装旧客户端将无法通过应用内更新验签**）：
   ```bash
   pnpm exec tauri signer generate -w ~/.tauri/nibdown.key
   ```
2. 将生成的**公钥**内容填入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey` 字段并提交到仓库。
3. 添加 GitHub Secrets：
   - `TAURI_SIGNING_PRIVATE_KEY`：私钥文件（`nibdown.key`）完整内容
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`：生成私钥时设置的密码（若未设密码可留空）

> 本地构建默认不加载 `src-tauri/tauri.updater.conf.json`，因此无需配置私钥即可正常执行桌面端本地构建；仅 CI 发版时注入该覆盖配置开启 `bundle.createUpdaterArtifacts: true`，由收尾任务统一生成并上传 `latest.json` 与 `android-latest.json`。

### 标准发版步骤

```bash
# 1. 统一更新 package.json、src-tauri/tauri.conf.json 与 src-tauri/Cargo.toml 的版本号
node scripts/version-sync.mjs --set 0.2.0

# 2. 校验三处版本号与目标 tag 是否一致
node scripts/version-sync.mjs --check v0.2.0

# 3. 提交版本变更并推送 tag 触发自动打包
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
git commit -m "chore: release v0.2.0"
git tag v0.2.0
git push origin main --tags
```

工作流全部成功后会自动生成并上传更新清单（`latest.json`、`android-latest.json`），随后自动正式发布 GitHub Release（正式版设为 Latest，预发布版保持 Pre-release），无需手动点击发布；若中途构建或清单校验失败，会保留为 Draft Release 以便排查后通过 `workflow_dispatch` 重跑。

### 安装包注意事项

- **Windows / macOS 免签安装包**：当前桌面端暂未接入代码签名与公证证书。Windows 首次运行可能提示 SmartScreen 警告；macOS 若提示“已损坏”或无法打开，可右键选择“打开”或在终端执行 `xattr -cr /Applications/Nibdown.app`。macOS 在应用内原地替换更新后，在未配置 Apple 公证签名时部分系统版本可能仍会重新提示 Gatekeeper 放行。
- **Linux 自动更新边界**：应用内自动更新仅适用于 `.AppImage` 运行方式；通过 `.deb` 或 `.rpm` 安装时，检测到新版本会引导前往 GitHub Releases 手动下载更新包。
- **Android 应用内更新与预发布 `versionCode`**：正式版通过应用内下载 APK 并经 SHA-256 校验后调起系统安装器（Android 8+ 首次安装需授权“安装未知应用”权限）。Tauri 2 基于 `major.minor.patch` 推导 `versionCode`，因此同主/次/修订号的预发布 APK（如 `v0.2.0-beta.1`）与正式版（`v0.2.0`）可能产生相同 `versionCode` 而无法直接覆盖安装，建议测试后先卸载再安装正式版。

## 开源协议

基于 [MIT License](./LICENSE) 开源。
