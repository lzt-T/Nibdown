# Tasks

## 1. 发布清单脚本与 CI 流水线

- [x] 1.1 新增 `scripts/generate-updater-manifests.mjs`（零依赖 Node ESM），按给定 Release 资产列表、`.sig` 内容、`android-meta.json`、版本号、发布时间与更新日志确定性生成 `latest.json`（覆盖 `windows-x86_64`、`darwin-aarch64`、`darwin-x86_64`、`linux-x86_64`）和 `android-latest.json`（含 `version`、`versionCode`、`notes`、`pub_date`、`url`、`sha256`、`size`），缺失任意必需资产或签名时非零退出并指出缺失项；确认脚本可通过 `--help` 或夹具输入执行。
- [x] 1.2 新增 `scripts/generate-updater-manifests.test.mjs`（遵循 `scripts/version-sync.test.mjs` 约定），覆盖完整清单生成、macOS 双架构资产不冲突、缺失 `.sig` 报错、缺失 Android 元数据报错与幂等重跑场景，并验证 `node --test scripts/generate-updater-manifests.test.mjs` 全部通过。
- [x] 1.3 新增 `src-tauri/tauri.updater.conf.json`（仅设置 `bundle.createUpdaterArtifacts: true`），确保基础 `src-tauri/tauri.conf.json` 不强制开启签名构建；检查确认本地无私钥情况下配置文件结构合法。
- [x] 1.4 更新 `.github/workflows/release.yml`：`prepare` 增加 `TAURI_SIGNING_PRIVATE_KEY` 必填校验（缺失时快速失败并列出名称）；`build-desktop` 注入 `TAURI_SIGNING_PRIVATE_KEY`（及可选密码）、`--config src-tauri/tauri.updater.conf.json` 与 `includeUpdaterJson: false`；`build-android` 在 `apksigner verify` 与上传 APK 后生成并导出含 `version`、`versionCode`（读取自 `tauri.properties`）、`sha256`、`size`、`apkName` 的 `android-meta.json` artifact；新增 `finalize-updater-manifests`（`needs: [prepare, build-desktop, build-android]`）拉取 `.sig` 内容与 `android-meta.json`，调用脚本生成两份清单并通过 `gh release upload --clobber` 上传；对 `.github/workflows/release.yml` 执行 YAML 语法校验确认无缩进或语法错误。
- [x] 1.5 更新 `README.md` 补充 `pnpm tauri signer generate` 密钥生成、`TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` Secrets 配置与离线备份提醒、macOS 未公证原地更新说明以及 Linux `.AppImage` 与 `.deb`/`.rpm` 自动更新边界说明，并核对文档步骤与 `release.yml` 一致。

## 2. Tauri 配置、最小权限拆分与 Rust 更新门面

- [x] 2.1 对齐现有 Tauri 2.9 生态引入依赖：在 `src-tauri/Cargo.toml` 添加 `tauri-plugin-opener`、`reqwest`（`rustls-tls`、`stream`、`json`）、`sha2`、`futures-util`（及桌面端目标条件依赖 `tauri-plugin-updater`、`tauri-plugin-process`），在 `package.json` 添加匹配的 `@tauri-apps/plugin-opener`（按项目 `pnpm` 规范安装）；确认 `cargo check` 通过。
- [x] 2.2 更新 `src-tauri/tauri.conf.json` 添加 `plugins.updater`（`endpoints` 指向 `https://github.com/lzt-T/Nibdown/releases/latest/download/latest.json`、`pubkey` 预留维护者填入的正式公钥、`windows.installMode: "passive"`），保持 `app.security.csp` 原样不变；更新 `src-tauri/capabilities/default.json` 仅追加限定于 `https://github.com/lzt-T/Nibdown/releases*` 的 `opener:allow-open-url` 作用域；新增 `src-tauri/capabilities/desktop.json`（限定 `"platforms": ["macOS", "windows", "linux"]`）授予 `updater:default` 与 `process:allow-restart`；确认 `src-tauri/gen/schemas/` 与能力配置校验无误。
- [x] 2.3 新增 `src-tauri/src/updater/` 模块（`mod.rs`、桌面端与 Android 条件分支）及 `src-tauri/src/commands/updater.rs`，在 `src-tauri/src/lib.rs` 注册插件与命令（`get_app_version`、`check_for_update`、`download_update`、`cancel_update_download`、`install_and_restart`、`can_install_apk`、`open_install_permission_settings`、`install_downloaded_apk`）：实现桌面端封装 `tauri-plugin-updater`（含 `APPIMAGE` 包类型识别、Ed25519 验签、下载取消与进度事件 `nibdown://updater-progress`），实现 Android 端 `reqwest` 流式下载至 `<app_cache_dir>/updates/`、清理过期 APK、SHA-256 校验与错误清理，并编写版本号比较与 SHA-256 校验等 Rust 单元测试；验证 `cargo test` 全部通过。

## 3. Android 原生安装与权限桥接

- [x] 3.1 更新 `src-tauri/gen/android/app/src/main/AndroidManifest.xml` 添加 `android.permission.REQUEST_INSTALL_PACKAGES`，并在 `src-tauri/gen/android/app/src/main/res/xml/file_paths.xml` 添加 `<cache-path name="updates" path="updates/" />`；核对 XML 格式及 `${applicationId}.fileprovider` 路径映射正确。
- [x] 3.2 新增轻量 Kotlin 安装与权限桥接（实现 `canRequestPackageInstalls()` 检查、跳转 `Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES` 设置页、以及通过 `FileProvider.getUriForFile(...)` 与 `Intent.ACTION_VIEW` 调起系统安装器），并与 Rust `updater` Android 分支连通，同时补充 ProGuard/R8 keep 规则避免 release 优化裁剪；在具备 Android SDK/NDK 的环境验证 Kotlin/Android 编译通过（如 `pnpm tauri android build --debug` 或 Gradle compile task）。

## 4. 前端更新状态、UI 交互、脏检查护航与双语适配

- [x] 4.1 扩展 `src/types/preferences.ts` 与 `src/stores/preferencesStore.ts`，持久化 `autoCheckUpdate: boolean`（默认 `true`，兼容旧数据结构）与 `skippedUpdateVersion: string | null`（默认 `null`）；在 `src/stores/__tests__/stores.test.ts` 补充默认值兼容与持久化单测并运行 `pnpm exec vitest run src/stores/__tests__/stores.test.ts` 通过。
- [x] 4.2 新增 `src/services/updater/updaterService.ts`（封装 Tauri IPC 调用、进度事件订阅与非 Tauri 预览环境防护）及 `src/stores/updaterStore.ts`（管理 `idle / checking / upToDate / available / downloading / ready / permissionRequired / error` 状态机、跳过版本判定、未读圆点与启动延迟 `2500ms` 静默检查）；补充单元测试验证启动静默检查失败不弹窗、跳过版本忽略规则、手动检查无视跳过标记与取消下载状态回退，运行对应 Vitest 用例通过。
- [x] 4.3 在 `src/i18n/messages.ts` 同步新增简体中文（`zh-CN`）与英文（`en-US`）全部更新文案（菜单项、当前版本、自动检查开关、Toast、弹窗各状态、进度、取消、跳过、权限引导、Linux 非 AppImage 提示与 GitHub Releases 兜底文案），确保两套语言键完全对齐且无缺失类型报错。
- [x] 4.4 新增 `src/components/UpdateDialog/index.tsx`（复用 `Dialog` 与 `Button`，清晰展示版本对比、更新日志、下载进度条与取消、Android 权限引导及「去授权 / 重新检查并安装」、失败或非 AppImage Linux 时的「前往 GitHub Releases 下载」兜底按钮）；更新 `src/components/TopBar/index.tsx`（移动端现有 `...` 菜单补充入口与未读圆点，桌面端右侧新增紧凑 `...` 菜单承载相同入口）；在 `src/pages/editor-workspace/index.tsx` 挂载启动静默检查、`UpdateDialog` 并将重启/调起安装动作接入 `dirtyGuard.runWithGuard(...)`；验证 `pnpm exec tsc --noEmit` 通过。

## 5. 集成校验

- [x] 5.1 运行完整本地校验：`node --test scripts/generate-updater-manifests.test.mjs`、`pnpm exec vitest run`、`pnpm exec tsc --noEmit`、`cargo test --manifest-path src-tauri/Cargo.toml`，确认全部通过。
- [x] 5.2 检查 `src-tauri/tauri.conf.json` 的 `app.security.csp` 未放宽 `connect-src`，核对 `src-tauri/capabilities/default.json` 与 `desktop.json` 权限隔离符合规格，并确认无未预期修改。

## Workflow follow-up

- 维护者在实施前/发版前运行 `pnpm tauri signer generate` 生成 Ed25519 密钥对，将公钥填入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`，将私钥（及可选密码）配置至 GitHub Secrets（`TAURI_SIGNING_PRIVATE_KEY`、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`）并离线备份。
- 推送正式版 tag（如 `v0.2.0`）验证 CI 全流程生成并上传 `.sig`、`latest.json`、`android-latest.json`，人工核对后发布 Release。
- 使用低版本安装包在 Windows NSIS（核对 `.md` 文件关联保留）、macOS、Linux AppImage/deb 与 Android 实机（含未授权未知来源权限跳转、返回继续安装、覆盖升级保留笔记）完成端到端回归测试。
- 完成代码评审与验证后归档本变更并核对归档后的规格。
