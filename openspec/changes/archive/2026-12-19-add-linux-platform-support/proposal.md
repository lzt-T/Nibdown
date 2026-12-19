# Proposal

## Why

Nibdown 当前在规格、打包配置、CI 构建矩阵与文档中仅声明并验证了 Windows、macOS、iOS 与 Android 四端，尽管底层 Rust 环境检测与前端类型已预留 `"linux"`，但 Linux 桌面端仍缺少正式支持闭环：缺少 Linux 打包元数据与完整图标尺寸覆盖、CI 未在 `ubuntu-latest` 上验证 Tauri 构建与真实打包产物、README 缺少 Linux 依赖与构建指引，且存在若干 WebKitGTK / POSIX 运行时隐患（`win.setTheme` 未捕获异步拒绝、POSIX `%2F` 解码双前导斜杠、Linux 字体回退缺失）。将 Linux 补齐为与 Windows / macOS 同级的桌面端一等公民，可以在几乎不扩大架构复杂度的前提下完成全桌面平台覆盖。

## What Changes

- **规格升级为五端支持**：将 `app-foundation` 从四端扩展为 Windows、macOS、Linux、iOS 与 Android 五端，将 Linux WebKitGTK 4.1+ 纳入最低 WebView 兼容性与字体回退要求；在 `local-image-assets` 中明确 POSIX 百分号编码 URI 路径（如 Linux/macOS `convertFileSrc` 生成的 `/%2F...`）的规范化与校验要求。
- **补全 Tauri Linux 打包元数据与图标（`src-tauri/tauri.conf.json`）**：保留 `bundle.targets: "all"`（默认覆盖 `deb`、`rpm`、`appimage`），补齐 `bundle.category`（`"Productivity"`）、`bundle.shortDescription`、`bundle.longDescription`、`bundle.linux`（`deb` 的 `section: "editors"`、`priority: "optional"` 及 `appimage.bundleMediaFramework: false`），并将已有 `icons/64x64.png` 与 `icons/icon.png` 纳入 `bundle.icon` 以适配 Linux 桌面启动器图标主题。
- **扩展 CI 桌面端构建与 `.deb` 打包验证（`.github/workflows/ci.yml`）**：在 `desktop-build` 矩阵新增 `ubuntu-latest`，安装 Linux GTK / WebKitGTK 依赖后执行 `pnpm tauri build --debug --bundles deb`，同时校验编译与真实 Linux 打包元数据；Windows 与 macOS 保持 `pnpm tauri build --debug --no-bundle`。
- **Linux 运行时最小加固**：
  - `src/hooks/useThemeSync.ts`：为 `win.setTheme(...)` 补充 `.catch(() => {})`，避免 Linux 窗口管理器不支持时产生未捕获 Promise 异常。
  - `src-tauri/src/protocol/mod.rs`：在 `normalize_uri_fs_path` 中折叠 POSIX 解码后产生的多余前导斜杠（如 `//home/...` -> `/home/...`），并补充 `%2F` 编码路径的单元测试。
  - `src/styles/theme.css`：在全局 `font-family` 中补充常见 Linux 系统与中文字体回退（`'Ubuntu'`、`'Cantarell'`、`'Noto Sans'`、`'Noto Sans CJK SC'`、`'Source Han Sans SC'`、`'WenQuanYi Micro Hei'`）。
- **补全 Linux 文档指引（`README.md`）**：更新支持平台声明为五端，补充 Linux 常见发行版（Debian/Ubuntu、Fedora、Arch）系统依赖、开发/打包命令及 Wayland/NVIDIA 下 WebKitGTK 渲染异常（`WEBKIT_DISABLE_DMABUF_RENDERER=1`）排查提示。
- **明确不纳入本次变更（Out of Scope）**：`.md` / `.markdown` 系统文件关联与双击启动（CLI 参数解析）、独立 GitHub Release 自动发布工作流、Flatpak / Snap / AUR 商店打包脚本。

## Capabilities

### New Capabilities
- 无（本次为既有跨平台基础能力与本地图片协议能力的范围扩展和加固）。

### Modified Capabilities
- `app-foundation`: 将跨平台应用打包与初始化从四端扩展为五端（新增 Linux 桌面端及构建打包校验场景）；WebView 兼容性要求纳入 Linux WebKitGTK 4.1+ 及 Linux 系统/中文字体回退。
- `local-image-assets`: 在 `nibdown-file:` 自定义协议路径规范化要求中明确支持 POSIX 百分号编码斜杠 URI（如 `nibdown-file://localhost/%2Fhome%2F...`），同时维持既有路径遍历拦截与授权边界。

## Impact

- **打包配置与图标**：`src-tauri/tauri.conf.json`（复用 `src-tauri/icons/` 已有 `64x64.png` 与 `icon.png`，不新增二进制资源）。
- **CI 流水线**：`.github/workflows/ci.yml`（`desktop-build` 矩阵新增 `ubuntu-latest` 任务并验证 `.deb` 打包）。
- **前后端源码与样式**：`src/hooks/useThemeSync.ts`、`src/styles/theme.css`、`src-tauri/src/protocol/mod.rs`。
- **文档**：`README.md`。
- **权限与安全边界**：`src-tauri/capabilities/default.json` 已使用 `desktop-schema.json` 且仅声明最小权限，CSP 已覆盖 `nibdown-file:`，两者均无需变更。
