# Design

## Context

变更动机与范围见 [proposal.md](proposal.md)，可观察行为契约见 [specs/app-updater/spec.md](specs/app-updater/spec.md) 与 [specs/release-automation/spec.md](specs/release-automation/spec.md)。

当前仓库关键现状与约束：
- **桌面与移动宿主**：Tauri 2.0 + Rust，前端 `src-tauri/tauri.conf.json` 的 `csp` 当前将 `connect-src` 严格限定为 `'self' ipc: http://ipc.localhost`。
- **发布流水线**：`.github/workflows/release.yml` 已在推送 `v*.*.*` tag 时并行构建 Windows（`x86_64` NSIS/WiX）、macOS（`aarch64` / `x86_64` `.dmg`）、Linux（`ubuntu-22.04` `.AppImage`/`.deb`/`.rpm`）及已签名 Android Universal `.apk`（固定 release keystore，`apksigner verify` 验签），挂载至单个 Draft GitHub Release。
- **Android 工程**：`src-tauri/gen/android/app/src/main/AndroidManifest.xml` 已内置 `androidx.core.content.FileProvider`（`authorities="${applicationId}.fileprovider"`），`tauri.properties` 已由 Tauri 自动维护 `tauri.android.versionName` 与 `tauri.android.versionCode`（如 `0.1.0` -> `1000`）。
- **未保存保护**：`src/hooks/useDirtyGuard.ts` 已统一封装切文件、重命名与关窗前的自动保存 Flush 或 `UnsavedDialog` 确认拦截。
- **UI 入口与偏好**：`src/stores/preferencesStore.ts` 通过 `localStorage` 持久化偏好（`nibdown.preferences.v1`）；移动端 `TopBar` 已有 `MoreHorizontal`（`...`）溢出菜单，桌面端 `TopBar` 目前仅展示主题、语言与保存控制。

## Goals / Non-Goals

**Goals:**
- 为桌面端与 Android 提供统一的前端状态机与交互体验（一套 `updaterStore`、`updaterService`、`UpdateDialog` 与 `TopBar` 菜单入口），底层按平台安全分流。
- 所有更新网络请求收敛在 Rust 原生层，保持前端 CSP 不放宽，并将桌面专用权限隔离至 `capabilities/desktop.json`。
- 发布流水线通过独立收尾 job 确定性生成 `latest.json` 与 `android-latest.json`，彻底消除并行构建写清单竞态，同时保证本地无私钥构建不受影响。
- 重启或调起系统安装器前无条件经过 `useDirtyGuard`，避免编辑内容丢失。

**Non-Goals:**
- 不引入第三方更新服务器、镜像或 CDN，不调用 GitHub Releases API（避免未认证限流）。
- 不支持预发布（prerelease）更新通道与 iOS 应用内自更新。
- 不在本次变更中引入 Apple 公证、Windows Authenticode 代码签名或 Android `.aab` / Google Play 通道。

## Decisions

### 1. 整体架构：统一前端状态机 + Rust 更新门面

```text
+-----------------------------------------------------------------------+
|                       Frontend (React + Zustand)                      |
|  TopBar (... Menu)  <-->  UpdateDialog  <-->  useDirtyGuard           |
|           ^                    ^                    |                 |
|           +-----------+--------+                    |                 |
|                       |                             v                 |
|                [updaterStore] <---> [updaterService (IPC)]            |
+-------------------------------------+---------------------------------+
                                      | invoke / Tauri Events
                                      v
+-----------------------------------------------------------------------+
|                      Rust Backend (Update Facade)                     |
|  commands/updater.rs  -->  updater/mod.rs                             |
|     - get_app_version         (desktop & android)                     |
|     - check_for_update        (desktop & android)                     |
|     - download_and_install_update (desktop) / download_update (both)  |
|     - cancel_update_download  (cancellation token in AppState)        |
|     - can_install_apk / open_install_permission_settings / install_apk|
+---------------------+---------------------------------+---------------+
                      |                                 |
      [cfg(desktop)]  |                                 |  [cfg(target_os = "android")]
                      v                                 v
  +-----------------------------------+   +----------------------------------+
  | tauri-plugin-updater              |   | reqwest (rustls-tls) + sha2      |
  | - latest.json                     |   | - android-latest.json            |
  | - Ed25519 公钥验签                 |   | - 流式写入 cache/updates/*.apk    |
  | - tauri-plugin-process 重启       |   | - SHA-256 校验 + 清理旧包         |
  +-----------------------------------+   +-----------------+----------------+
                                                            |
                                                            v
                                          +----------------------------------+
                                          | Kotlin Bridge (MainActivity /    |
                                          | local plugin helper)             |
                                          | - canRequestPackageInstalls()    |
                                          | - ACTION_MANAGE_UNKNOWN_APP_     |
                                          |   SOURCES 设置页引导              |
                                          | - FileProvider + ACTION_VIEW     |
                                          |   调起系统 PackageInstaller       |
                                          +----------------------------------+
```

- **理由**：桌面端直接复用官方 `tauri-plugin-updater` 的成熟验签与原地替换能力；Android 端把 HTTP 下载、取消、进度上报与 SHA-256 校验留在 Rust 层（共享 `rustls-tls`，规避 OpenSSL 交叉编译问题），仅将依赖 Android `Context`/`Intent` 的权限检查与安装器调起交给最小化的 Kotlin 桥接。
- **替代方案**：
  - *前端直接 `fetch` 清单*：需要放宽 `connect-src` CSP，且 Android 端仍需原生下载/安装，安全边界变弱。放弃。
  - *Android 全量用 Kotlin `DownloadManager` 实现*：进度事件与取消需要额外的广播接收器与跨层同步，且难以复用统一的 Rust 校验与超时控制。放弃。

### 2. 更新源、通道与清单格式

仅请求 GitHub Releases 正式版静态直链：
- 桌面端：`https://github.com/lzt-T/Nibdown/releases/latest/download/latest.json`
- Android：`https://github.com/lzt-T/Nibdown/releases/latest/download/android-latest.json`

桌面端 `latest.json`（标准 Tauri v2 格式）：

```json
{
  "version": "0.2.0",
  "notes": "Release notes markdown...",
  "pub_date": "2026-12-20T08:00:00Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "<base64 .sig content>",
      "url": "https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/..."
    },
    "darwin-aarch64": { "signature": "...", "url": "..." },
    "darwin-x86_64": { "signature": "...", "url": "..." },
    "linux-x86_64": { "signature": "...", "url": "..." }
  }
}
```

Android `android-latest.json`：

```json
{
  "version": "0.2.0",
  "versionCode": 2000,
  "notes": "Release notes markdown...",
  "pub_date": "2026-12-20T08:00:00Z",
  "url": "https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_android_universal.apk",
  "sha256": "<lowercase 64-char hex>",
  "size": 12345678
}
```

- **理由**：`/releases/latest/download/` 由 GitHub 自动指向最新已发布的正式版（跳过 Draft 与 Prerelease），无 API 速率限制；正式版 semver 递增天然确保 Android `versionCode` 单调递增；拆分为两份 JSON 让桌面端保持 Tauri v2 原生结构，Android 字段互不干扰。

### 3. CI 密钥隔离与确定性收尾 Job

- **本地无密钥构建隔离**：不在基础 `src-tauri/tauri.conf.json` 中硬编码 `bundle.createUpdaterArtifacts: true`。新增 `src-tauri/tauri.updater.conf.json`（仅包含 `bundle.createUpdaterArtifacts: true`），`release.yml` 的 `build-desktop` 通过 `--config src-tauri/tauri.updater.conf.json` 注入。基础配置仅写入 `plugins.updater`（`endpoints`、`pubkey`、`windows.installMode: "passive"`）。
- **并发防竞态**：

```text
  [prepare]
    - 校验 tag 与版本一致
    - 校验 Android 4 个 Secrets + TAURI_SIGNING_PRIVATE_KEY
    - 创建或复用 Draft Release
        |
        +-------------------------------+-------------------------------+
        v                                                               v
  [build-desktop x4]                                            [build-android]
    - includeUpdaterJson: false                                   - 签名 + apksigner verify
    - 上传安装包 + .sig                                             - 上传 APK
                                                                  - 导出 android-meta.json artifact
        |                                                               |
        +-------------------------------+-------------------------------+
                                        v
                          [finalize-updater-manifests]
                            - 下载 Release 中 .sig 资产信息与 body
                            - 读取 android-meta.json artifact
                            - node scripts/generate-updater-manifests.mjs
                            - gh release upload --clobber latest.json android-latest.json
```

- **理由**：`tauri-apps/tauri-action@v0` 若在 4 个并行 matrix job 中各自生成并上传 `latest.json`，极易发生后上传者覆盖先上传者的竞态。统一收尾 job 保证两份清单严格原子且可幂等重跑；若任一平台安装包、`.sig` 或 Android 元数据缺失，脚本直接非零退出并列出缺失项。
- **macOS 双架构与 Windows/Linux 资产匹配**：`generate-updater-manifests.mjs` 根据真实上传资产列表（如 `gh release view --json assets`）按明确后缀与架构规则匹配（避免假设固定文件名版本拼接细节），并从对应 `.sig` 下载读取签名正文。

### 4. 客户端两阶段流程：先下载校验，再过 Dirty Guard，最后安装/重启

- **下载与安装解耦**：
  - 桌面端：`check_for_update` 缓存 `tauri_plugin_updater::Update` 对象在 `AppState`（或按版本持有）；用户确认后执行 `download_update`（流式下载并向前端发送 `nibdown://updater-progress` 事件、支持 `cancel_update_download` 取消、完成后校验 Ed25519 签名并进入 `ready` 状态）；随后前端调用 `dirtyGuard.runWithGuard(() => updaterService.installAndRestart())` 完成落盘/确认后执行安装并重启。
  - Android：`check_for_update` 拉取 `android-latest.json` 并与当前应用版本/versionCode 比对；用户确认后执行 `download_update` 清理 `<app_cache_dir>/updates/` 过期文件、流式下载并计算 SHA-256，校验失败立即删除并返回错误；校验通过进入 `ready` 状态，检查 `can_install_apk()`：
    - 若未授权：UI 切至权限引导状态，点击「去授权」调用 `open_install_permission_settings()` 跳转 `Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES`；用户从设置页返回（或再次点击安装）时保留已下载 APK 直接重新校验权限并调起安装，无需重复下载。
    - 若已授权：通过 `dirtyGuard.runWithGuard(...)` 护航，最终调用 Kotlin `installApk(path)` 通过 `FileProvider.getUriForFile(...)` 与 `Intent.ACTION_VIEW`（`application/vnd.android.package-archive`，携带 `FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK`）调起系统安装器。
- **理由**：将「耗时下载」与「中断会话的安装/重启」解耦，使 `useDirtyGuard` 只在真正重启/跳转安装器的瞬间介入，避免下载过程中长时间占用用户确认状态或阻塞编辑。
- **非 Tauri / Dev 调试环境防护**：前端检测是否为 Tauri 运行时（`__TAURI_INTERNALS__`），非 Tauri 预览环境禁用/降级更新检查；桌面端 debug 构建允许检查与提示，但在触发覆盖安装前提示或跳过真实替换，避免误覆开发二进制。

### 5. Android Kotlin 桥接实现方式

在 `src-tauri/gen/android` 内新增轻量辅助类（如 `AppUpdaterBridge.kt`）并通过 Tauri v2 移动端插件机制或最小 JNI/Plugin 注册与 Rust 侧通信。实施时优先评估最小改动路径：
- 新增本地轻量 Tauri Android 插件（位于 `src-tauri/gen/android` 或 `src-tauri/plugins/android-updater`），避免手写易碎的裸 JNI 签名；并在 `AndroidManifest.xml` 增加 `<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />`，在 `res/xml/file_paths.xml` 增加 `<cache-path name="updates" path="updates/" />`。
- **注意**：需核对 `src-tauri/gen/android/app/src/main/java/.../generated/proguard-wry.pro` 及 release `optimization.enable = true` 的混淆规则，确保桥接类/方法在 release R8/ProGuard 优化下不被裁剪。

### 6. 最小权限拆分与 UI 入口收敛

- **Capabilities**：
  - `src-tauri/capabilities/default.json`：保留现有权限，仅追加限定于 `https://github.com/lzt-T/Nibdown/releases*` 的 `opener:allow-open-url` 权限（使用对象 `allow` 作用域规则），确保跨端点击手动下载兜底链接可用且无法打开任意协议/域名。
  - 新增 `src-tauri/capabilities/desktop.json`：设置 `"platforms": ["macOS", "windows", "linux"]`，授予 `updater:default` 与 `process:allow-restart`。
- **偏好持久化**：在 `src/types/preferences.ts` 与 `src/stores/preferencesStore.ts` 中增量新增：
  - `autoCheckUpdate: boolean`（默认 `true`，旧数据缺失时回退为 `true`）
  - `skippedUpdateVersion: string | null`（默认 `null`）
- **UI 入口与状态**：
  - 移动端 `TopBar`：在现有 `MoreHorizontal` 菜单内新增「检查更新（vX.Y.Z）」与「自动检查更新」勾选项；有未读可用更新时在 `MoreHorizontal` 图标右上角显示克制的钴蓝小圆点。
  - 桌面端 `TopBar`：在右侧操作区（语言切换与 `SaveControl` 之间或最右侧）新增紧凑 `MoreHorizontal` 菜单，收纳相同两项，维持当前极简晴空釉瓷顶栏视觉节奏。
  - `UpdateDialog`：复用 `src/components/ui/dialog.tsx` 与 `Button`，按状态机渲染 `idle / checking / upToDate / available / downloading / ready / permissionRequired / error`（以映射表/子组件驱动清晰状态分发），桌面端非 AppImage Linux 包或网络/校验错误时显式展示「前往 GitHub Releases 下载」兜底按钮。
  - `src/i18n/messages.ts`：同步补齐 `zh-CN` 与 `en-US` 全部更新文案。

### 7. 错误与环境适配策略

- **启动检查延迟与超时**：应用挂载后延迟 `2500ms` 触发静默检查（避开首屏渲染与本地工作区加载峰值），请求超时设置为检查 `10s`、下载连接 `15s`（无总时长硬上限避免大包被中断，改由用户取消与读取超时控制）。
- **Linux 包类型识别**：在 Rust 侧通过检测环境变量 `APPIMAGE`（是否非空）判断当前是否为 AppImage 运行；非 AppImage（如 `.deb` / `.rpm`）在发现新版本时直接引导前往 GitHub Releases 下载，避免用户下载后因缺少权限原地替换失败。

## Risks / Trade-offs

- **[macOS 未公证/未签名的更新体验]** → 当前仓库未配置 Apple Developer 签名与公证，macOS 上替换 `.app` 后可能触发系统 Gatekeeper 重新提示允许运行。缓解：在 `README.md` 与弹窗兜底说明中如实提示，后续接入 Apple 签名公证后无需改动更新架构即可无缝生效。
- **[Android 8+ 未知来源权限与 R8 裁剪]** → Release 构建开启了 `optimization.enable = true`，未加 keep 规则的反射调用可能在正式包崩溃。缓解：在 ProGuard 规则中显式保留桥接类，并在实机 Release 签名包上完整回归权限跳转、返回继续安装与覆盖升级（验证本地笔记与偏好数据保留）。
- **[国内直连 GitHub Releases 可能超时或偏慢]** → 纯 GitHub 直连是当前已确认的零运维选择。缓解：静默检查失败零打扰；下载提供进度、取消与重试；任何失败均提供浏览器打开 Release 页的兜底入口。
- **[Tauri updater 密钥管理]** → `TAURI_SIGNING_PRIVATE_KEY` 丢失后已安装旧客户端无法验签新版本，必须换钥重新手动安装。缓解：在 `README.md` 中强调离线备份密钥（与 Android keystore 同级保管），并将公钥提交至 `src-tauri/tauri.conf.json`。
- **[Linux `.deb`/`.rpm` 无法原地自更新]** → 仅 `.AppImage` 支持用户态原地替换。缓解：运行时识别 `APPIMAGE` 环境变量，非 AppImage 优雅降级为打开 GitHub Releases 手动下载。
- **[`tauri-plugin-updater` 依赖版本与 Tauri 2.9 兼容性]** → 实施时需对齐当前 `Cargo.toml` / `package.json` 的 Tauri 2.9.x 生态版本（`tauri-plugin-updater`、`tauri-plugin-process`、`tauri-plugin-opener` 及其 `@tauri-apps/plugin-*` 前端包），并确认 `src-tauri/gen/schemas/` 与 `desktop.json` 校验通过。

## Migration Plan

1. **一次性密钥准备（维护者执行）**：使用 `pnpm tauri signer generate` 生成 Ed25519 密钥对，将公钥写入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`，将私钥（及可选密码）填入 GitHub Secrets 的 `TAURI_SIGNING_PRIVATE_KEY`（与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`），并离线备份私钥。
2. **首个支持自动更新的版本发布**：推送包含本变更的正式版 tag（如 `v0.2.0`），验证 CI 成功产出并上传全部安装包、`.sig`、`latest.json` 与 `android-latest.json`；人工检查无误后将 Draft Release 转为正式发布。
3. **升级回归验证**：从上一个正式版（或预置的低版本测试包）分别在 Windows NSIS、macOS、Linux AppImage 与 Android 实机验证发现新版本、下载、验签/SHA-256、脏检查护航及升级后数据保留（Android 本地笔记与 Windows `.md` 文件关联）。
4. **回滚策略**：若某版本发现更新清单异常，可立即在 GitHub Release 中撤回或用 `workflow_dispatch` 修复后重新生成并 `--clobber` 覆盖 `latest.json` / `android-latest.json`，无需更改已发客户端代码；如需紧急停用某版本推送，可在 Release 上将其标记为 Draft 或回退清单内容至前一稳定版本。

## Open Questions

- 无阻塞架构或规格的未决问题。维护者在实施阶段生成 Tauri updater 密钥对后直接填入 `src-tauri/tauri.conf.json` 与 GitHub Secrets 即可。
