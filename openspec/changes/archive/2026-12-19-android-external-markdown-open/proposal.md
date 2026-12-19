# Proposal

## Why

当前 Nibdown 仅在桌面端（Windows / macOS / Linux）实现了系统文件关联与外部打开链路，Android 端缺少接收外部文件的 `intent-filter`、原生 `Intent`/`content://` URI 读取、Rust 桥接命令以及移动端启动/前台消费逻辑。用户在微信等 Android 应用中点击 `.md` 文件选择「用其他应用打开」或「分享」时，无法在系统列表中看到或成功用 Nibdown 打开该文档，只能手动先保存到本地再从应用内导入，严重影响移动端阅读与编辑体验。

## What Changes

- **声明兼容微信的 Android 外部文件接收能力**：在 `AndroidManifest.xml` 中为 `MainActivity` 增加 `ACTION_VIEW`（支持 `content://` 与 `file://`）和 `ACTION_SEND` 的 `<intent-filter>`，MIME 覆盖 `text/markdown`、`text/x-markdown`、`text/plain`、`application/octet-stream`，刻意避免使用 `*/*` 以防在图片、视频、PDF 选择器中产生噪音。
- **新增轻量 Android 原生外部文件插件（`ExternalFilePlugin.kt`）**：沿用既有 `AppUpdaterPlugin.kt` 模式，无新增第三方依赖。在 `load`（冷启动）与 `onNewIntent`（热启动）中立即通过 `ContentResolver` 读取传入的 `content://` / `file://` URI 及 `OpenableColumns.DISPLAY_NAME`，执行扩展名白名单（`.md` / `.markdown` / `.txt`，以及无后缀但 MIME 为文本类型的兜底）、10 MB 大小上限与严格 UTF-8 编码校验（剥离 BOM），并将合法内容暂存至 `<cacheDir>/incoming/` 或记录结构化错误。同步在 `proguard-rules.pro` 补充保留规则避免 Release 构建裁剪。
- **新增 Rust 外部文件桥接与智能去重导入逻辑**：在 Rust 侧新增 Android 外部文件插件桥接与待处理消费命令，将暂存文档自动导入移动端沙盒根目录 `notes/`。导入时规范化文件名（`.txt` 归一化为 `.md`、清理非法字符），并执行**内容去重**（扫描同名及同名递增序列；若已存在内容完全一致的文件则直接复用该文件路径，否则递增 `stem-1.md` 原子写入以避免覆盖本地改动）；消费完成后立即清理暂存文件。
- **打通前端移动端冷启动与热启动打开流程**：在 `useWorkspaceActions.ts` 中，移动端完成 `initMobileWorkspace` 与 `restoreSessionForWorkspace` 后立即消费待打开的外部文件；热启动场景通过插件事件监听与 `visibilitychange` 回到前台的幂等消费兜底。成功导入后刷新侧边栏文件树，并以永久标签页打开（或激活已有同路径标签），同时保留其他已开标签的未保存草稿。
- **补齐双语错误与状态提示**：新增 `UNSUPPORTED_EXTERNAL_FILE`、`EXTERNAL_FILE_TOO_LARGE`、`EXTERNAL_FILE_READ_FAILED` 等结构化错误码，并在 `src/i18n/messages.ts` 同步补充简体中文（`zh-CN`）与英文（`en-US`）提示文案。
- **明确不纳入本次变更（Out of Scope）**：iOS 系统「打开方式」/ Share Extension、直接回写外部应用私有 `content://` URI、导入 `.md` 同目录相对本地图片（单文件 `content://` 场景无法访问外部目录）、多文件批量分享（`ACTION_SEND_MULTIPLE`）。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `workspace-file-management`: 扩展移动端外部文件导入要求，支持 Android `ACTION_VIEW` / `ACTION_SEND` 外部 Markdown/TXT 自动导入至 `notes/` 根目录、同名同内容去重复用、同名异内容递增保存，以及非法/二进制/超限文件的安全拦截与双语错误提示。
- `document-tabs`: 明确 Android 外部打开文档时，若对应路径已打开则激活现有标签，否则新增并激活永久标签且不丢弃其他标签的未保存草稿。
- `app-foundation`: 新增 Android 外部 Markdown Intent 集成要求，规定兼容微信的 `intent-filter` 范围、无通配符 `*/*` 约束、原生层即时暂存与消费后清理、不放宽前端 CSP，以及 ProGuard/R8 保留规则。

## Impact

- **Android 原生工程**：修改 `src-tauri/gen/android/app/src/main/AndroidManifest.xml` 与 `src-tauri/gen/android/app/proguard-rules.pro`；新增 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/ExternalFilePlugin.kt`。
- **Rust 后端**：新增 `src-tauri/src/external_open/` 模块（Android 桥接与跨平台消费门面）；修改 `src-tauri/src/error.rs`、`src-tauri/src/fs/mod.rs`、`src-tauri/src/commands/document.rs`、`src-tauri/src/commands/workspace.rs`、`src-tauri/src/lib.rs`。
- **前端存储层、工作区引导与文案**：修改 `src/services/storage/storageAdapter.ts`、`src/services/storage/tauriStorageAdapter.ts`、`src/pages/editor-workspace/hooks/useWorkspaceActions.ts`、`src/i18n/messages.ts` 及相关单元测试。
- **依赖与安全边界**：无新增第三方 crate 或 npm 包；不放宽 `src-tauri/tauri.conf.json` 的 `app.security.csp`。
