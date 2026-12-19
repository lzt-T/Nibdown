# Proposal

## Why

Nibdown 已通过 Git tag 工作流自动化打包并发布 Windows、macOS、Linux 桌面端安装包及签名 Android Universal APK 至 GitHub Releases，但客户端尚无应用内更新检查与升级能力，用户必须定期手动访问发布页核对并下载安装包。在发布流水线就绪的基础上补齐桌面端与 Android 应用内自动更新，能够显著降低用户升级成本，同时保持产品纯本地优先、离线可用与不放宽前端安全策略的既有约束。

## What Changes

- **新增桌面端（Windows / macOS / Linux）应用内自动更新**：接入 Tauri v2 官方 `tauri-plugin-updater` 与 `tauri-plugin-process`，从 GitHub Releases 直连读取正式版 `latest.json`，支持启动静默检查、用户确认后流式下载（展示进度）、Ed25519 公钥验签与重启安装。
- **新增 Android 应用内更新与安装引导**：在 Rust 侧通过 `rustls-tls` 发起请求读取正式版 `android-latest.json` 并流式下载 APK（支持进度与取消），完成 SHA-256 完整性校验后清理过期缓存包，并通过轻量 Kotlin 桥接复用既有 `FileProvider`（`${applicationId}.fileprovider`）调起系统安装器；针对 Android 8+ 未授予定向安装未知应用权限的场景提供一键跳转设置与返回后继续安装引导。
- **统一检查时机、偏好设置与交互入口**：
  - 仅追踪正式版（Stable），直连 `https://github.com/lzt-T/Nibdown/releases/latest/download/...`（零 GitHub API 限流风险）。
  - 启动延迟 2–3 秒后在 `autoCheckUpdate`（默认开启）时后台静默检查；离线、超时或网络失败静默结束、零弹窗打扰。
  - 发现新版本且不等于 `skippedUpdateVersion` 时展示非阻塞 Toast 与顶栏入口未读圆点；桌面端与 Android 统一在用户确认后再开始下载。
  - 移动端 `TopBar` 在现有 `...` 溢出菜单中增加「检查更新（含当前版本）」与「自动检查更新」开关；桌面端 `TopBar` 右侧新增紧凑 `...` 更多菜单承载相同入口，保持顶栏简洁。
  - 新增统一 `UpdateDialog` 弹窗，展示版本对比、更新日志、下载进度与取消按钮、「跳过此版本」「稍后提醒」「立即更新 / 下载并安装」，以及在网络失败或 Linux `.deb`/`.rpm` 等不支持原地更新的场景下提供通过 `tauri-plugin-opener` 跳转 GitHub Releases 的手动下载兜底。
  - 安装或重启前强制通过既有 `useDirtyGuard` 护航，确保自动保存静默落盘或由 `UnsavedDialog` 保护未保存编辑。
  - 所有新增界面文案、状态、权限引导与错误提示同步覆盖简体中文（`zh-CN`）与英文（`en-US`）。
- **保持安全边界与最小权限拆分**：所有更新网络请求均在 Rust 侧完成，不放宽前端 `app.security.csp`；桌面端专用 `updater` / `process` 权限拆分至独立 `src-tauri/capabilities/desktop.json`，`default.json` 仅新增限定于 `https://github.com/lzt-T/Nibdown/releases*` 的外链打开权限。
- **扩展发布流水线生成更新清单（不阻塞本地无私钥构建）**：
  - 通过独立 CI 覆盖配置 `src-tauri/tauri.updater.conf.json` 开启 `bundle.createUpdaterArtifacts: true`，本地无私钥构建不受影响。
  - `release.yml` 的 `prepare` 阶段新增 `TAURI_SIGNING_PRIVATE_KEY` 必填校验；`build-desktop` 并行上传安装包及 `.sig` 签名（关闭 `includeUpdaterJson` 避免并发竞态）；`build-android` 计算已签名 APK 的 SHA-256、体积与 `versionCode`；新增收尾任务 `finalize-updater-manifests` 确定性生成并覆盖上传 `latest.json` 与 `android-latest.json`。
- **明确不纳入本次变更（Out of Scope）**：iOS 应用内自动更新、第三方 CDN/镜像/代理源、预发布（prerelease）更新通道、Apple Developer 代码签名与公证、Windows Authenticode 代码签名以及 Google Play 上架分发。

## Capabilities

### New Capabilities
- `app-updater`: 定义桌面端与 Android 统一的应用内更新检测、用户确认下载与验签/校验、Android 未知来源权限引导与系统安装调起、未保存文档护航、离线静默容错与手动下载兜底、偏好与双语 UI 入口，以及保持前端 CSP 与最小权限拆分的安全边界。

### Modified Capabilities
- `release-automation`: 补充桌面端 updater 产物签名与缺失私钥快速失败（同时保留本地无密钥构建能力），以及在并行构建完成后通过确定性收尾步骤生成并幂等上传 `latest.json` 与 `android-latest.json` 更新清单。

## Impact

- **前端 UI、状态与文案**：新增 `src/components/UpdateDialog/index.tsx`、`src/services/updater/updaterService.ts`、`src/stores/updaterStore.ts`（含测试）；修改 `src/components/TopBar/index.tsx`、`src/pages/editor-workspace/index.tsx`、`src/stores/preferencesStore.ts`、`src/types/preferences.ts`、`src/i18n/messages.ts`。
- **Rust 后端与 Tauri 配置/权限**：新增 `src-tauri/src/updater/`、`src-tauri/src/commands/updater.rs` 与 `src-tauri/capabilities/desktop.json`、`src-tauri/tauri.updater.conf.json`；修改 `src-tauri/Cargo.toml`、`src-tauri/src/lib.rs`、`src-tauri/src/commands/mod.rs`、`src-tauri/tauri.conf.json`、`src-tauri/capabilities/default.json`；引入 `tauri-plugin-updater`、`tauri-plugin-process`、`tauri-plugin-opener`、`reqwest`（`rustls-tls`）、`sha2` 等依赖及对应前端 `@tauri-apps/plugin-*` 包（仅在实施阶段按项目 `pnpm` 规范安装）。
- **Android 原生工程**：修改 `src-tauri/gen/android/app/src/main/AndroidManifest.xml`（`REQUEST_INSTALL_PACKAGES`）与 `src-tauri/gen/android/app/src/main/res/xml/file_paths.xml`（暴露缓存 `updates/` 目录），新增轻量 Kotlin 安装与权限检查桥接代码。
- **CI/CD 与脚本**：新增 `scripts/generate-updater-manifests.mjs` 及单元测试；修改 `.github/workflows/release.yml` 与 `README.md`（补充 Tauri updater 密钥生成、Secrets 配置、平台更新边界说明）。
