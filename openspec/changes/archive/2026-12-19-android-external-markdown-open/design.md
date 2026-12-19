# Design

## Context

当前状态与约束（变更动机见 `proposal.md` - Why）：
- 桌面端已通过 `tauri_plugin_single_instance`、`std::env::args_os` 与 macOS `RunEvent::Opened` 将外部文件路径写入 `AppState.pending_open_file`，并通过 `nibdown://open-file` 事件通知前端（`src-tauri/src/lib.rs`）。
- Android 端 `MainActivity` 使用 `android:launchMode="singleTask"`，但 `AndroidManifest.xml` 仅声明了 `MAIN / LAUNCHER`。微信等应用打开/分享文件时通常传递临时只读的 `content://` URI（如 `com.tencent.mm.external.fileprovider`），且 MIME 常被标记为 `application/octet-stream` 或 `text/plain`，部分 URI 路径还不带 `.md` 后缀。
- 项目已有可复用的轻量 Android 原生插件范式：`AppUpdaterPlugin.kt` + `src-tauri/src/updater/android.rs`（`api.register_android_plugin(...)` + `proguard-rules.pro`），以及移动端沙盒根目录 `notes/` 与原子写文件工具（`src-tauri/src/fs/mod.rs`）。
- `src/pages/editor-workspace/hooks/useWorkspaceActions.ts` 中 `env.isMobile` 分支在 `initMobileWorkspace` + `restoreSessionForWorkspace` 后直接 `return`，未消费待打开文件。

## Goals / Non-Goals

**Goals:**
- 在不引入新第三方依赖、不放宽前端 CSP 的前提下，完整打通 Android 微信（及其他文件应用）冷启动与热启动打开 `.md` / `.markdown` / `.txt` 的原生 -> Rust -> 前端链路。
- 保障外部文件打开时的幂等去重、本地改动防覆盖、临时文件清理、异常输入安全拦截与双语提示。

**Non-Goals:**
- 不实现直接回写外部应用私有 `content://` URI。
- 不实现临时只读预览模式（用户已确认自动导入方案）。
- 不处理 `ACTION_SEND_MULTIPLE` 多文件批量分享、iOS 外部打开及同目录相对图片导入。

## Decisions

### 1. 自动导入 `notes/` 根目录而非临时只读预览
- **选择**：将外部文件直接导入应用沙盒根目录 `notes/`，以可编辑的永久标签页打开，重启后会话依然保留。
- **理由**：微信 `content://` URI 仅有临时只读权限，进程重启后即失效；直接导入可完全复用现有 `notes/` 工作区、文件树刷新、自动保存与会话恢复机制，无需引入新的“临时预览 + 一键导入”状态机。
- **替代方案**：暂存缓存目录做只读预览 + 顶部栏「导入」按钮——虽避免在笔记列表留下临时副本，但增加了交互步骤和额外 UI/状态复杂度。

### 2. `AndroidManifest.xml` 精确组合 Intent-Filter（兼容微信且无 `*/*` 噪音）
- **选择**：为 `MainActivity` 配置两组独立意图过滤规则：
  - `ACTION_VIEW`：含 `DEFAULT` 与 `BROWSABLE` category，显式声明 `<data android:scheme="content" />` 与 `<data android:scheme="file" />`，搭配 4 种 MIME：`text/markdown`、`text/x-markdown`、`text/plain`、`application/octet-stream`。
  - `ACTION_SEND`：含 `DEFAULT` category，**禁止**声明 `android:scheme`（因为分享 URI 位于 `Intent.EXTRA_STREAM` 而非 `intent.data`），仅声明上述 4 种 MIME。
- **理由**：微信打开 `.md` 常发 `application/octet-stream` 或 `text/plain`；同时避开 `*/*`，避免用户在微信或文件管理器点开图片、视频、PDF 时 Nibdown 频繁出现在推荐列表。
- **替代方案**：声明 `*/*` 兜底——命中率 100%，但系统选择器噪音过大。

### 3. 复用 Tauri Android Plugin + `<cacheDir>/incoming/` 即时暂存
- **选择**：新增 `ExternalFilePlugin.kt`（通过 `Builder::new("nibdown-external-file").setup(|app, api| api.register_android_plugin(...))` 注册），在插件生命周期中立即处理 Intent：
  - **冷启动**：在 `load(webView)` 中检查 `activity.intent`。
  - **热启动**：在 `onNewIntent(intent)` 中处理新 Intent（配合 `singleTask`）。
  - 提取 URI（`ACTION_VIEW` 取 `intent.data`；`ACTION_SEND` 兼容 Android 13+ `getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)` 与旧版 API）。
  - 立即通过 `ContentResolver` 查询 `OpenableColumns.DISPLAY_NAME` 并读取输入流，校验通过后写入 `<cacheDir>/incoming/<uuid>.md` 暂存，将 `{ stagedPath, suggestedName }` 或结构化错误存入进程内待消费槽位；处理完成后清除/标记该 Intent，防止配置变更或重复回调二次导入。
  - 热启动时向前端发送插件事件（如 `trigger("external-file-received", JSObject())` 并转发为 Tauri 事件或直接通知前端触发消费）；前端同时在 `document` 的 `visibilitychange`（切回 `visible`）时执行幂等消费，彻底消除事件到达时 WebView 尚未挂载监听的竞态窗口。
  - 消费完成后立即删除对应暂存文件，并在插件初始化或读取时顺带清理过期残留文件。
- **理由**：规避 `content://` 临时授权随 Activity 切换过期的问题，也避免把最大 10 MB 的文档内容作为大字符串直接经由 JNI JSON 返回给 WebView。
- **替代方案**：只向前端传 `content://` URI，再让 JS/Rust 通过 `plugin-fs` 读——容易在冷启动/切后台时权限失效或校验能力受限，且难以在 Kotlin 侧完成精确的流式截断保护。

### 4. 输入校验边界（Kotlin 原生层）
- **扩展名与 MIME 白名单**：优先从 `DISPLAY_NAME` 获取文件名（缺失时回退 URI 最后路径段）；允许 `.md`、`.markdown`、`.txt`（大小写不敏感）。若文件名无扩展名，仅在 MIME 为 `text/markdown`、`text/x-markdown` 或 `text/plain` 时放行并补全 `.md`；若 MIME 为 `application/octet-stream` 且无扩展名，或扩展名为 `.pdf`/`.png`/`.zip` 等，直接判定为不支持。
- **大小上限**：流式读取最多 `10 * 1024 * 1024 + 1` 字节（10 MB），超限立即中止读取并返回 `EXTERNAL_FILE_TOO_LARGE`，防止大二进制文件导致 OOM。
- **编码校验**：使用严格 UTF-8 解码器（`CodingErrorAction.REPORT`）验证字节流合法性，若含非法字节序列则判定为二进制/非 UTF-8 文件并返回 `UNSUPPORTED_EXTERNAL_FILE`；解码成功后剥离可选开头 UTF-8 BOM（`\uFEFF`）。
- **默认文件名兜底**：当有效文本无可读文件名时回退为 `imported.md`。

### 5. Rust 端统一落盘与智能内容去重算法
- **选择**：在 `src-tauri/src/fs/mod.rs` 抽出可复用的 `import_markdown_with_dedupe(root: &Path, suggested_name: &str, content: &str)` 纯文件系统函数（同时服务既有手动导入或仅 Android 外部打开；若为保持最小改动范围，可直接在 `commands/document.rs` / `external_open/` 复用并补充单测）：
  1. 清理文件名中的非法字符与路径分隔符，将 `.txt`（及无扩展名）归一化为 `.md`，保留 `.md` / `.markdown` 扩展名。
  2. 依次检查 `base_name`、`stem-1.ext`、`stem-2.ext`...：
     - 若路径**不存在**：调用 `atomic_write_text` 原子写入并返回新文件 `DocumentPayload`。
     - 若路径**已存在**且为普通文件：读取现有内容（UTF-8），若与 `content` **完全一致**，直接复用该路径并返回 `DocumentPayload`，不创建新副本；否则继续尝试下一个递增序号。
- **理由**：用户经常在微信群重复点击同一份文档，精确内容去重既避免产生 `方案-1.md`、`方案-2.md` 垃圾副本，又保证本地已修改的同名文件或对方发送的新版本绝不会被覆盖。
- **替代方案**：每次无条件递增命名——逻辑简单但重复查看体验差；同名直接覆盖——存在丢失用户本地编辑的数据风险。

### 6. 错误码、跨端接口与 ProGuard 规则
- 在 `src-tauri/src/error.rs` 新增：
  - `UnsupportedExternalFile(String)` → `UNSUPPORTED_EXTERNAL_FILE`
  - `ExternalFileTooLarge { max_mb: usize }` → `EXTERNAL_FILE_TOO_LARGE`
  - `ExternalFileReadFailed(String)` → `EXTERNAL_FILE_READ_FAILED`
- 在 `src-tauri/src/external_open/` 提供跨平台一致的命令 `consume_pending_external_open`（桌面端返回 `Ok(None)`，Android 端拉取插件待消费槽位 → 校验暂存路径位于 `<cacheDir>/incoming` 边界内 → 读入 UTF-8 文本 → 删除暂存文件 → 调用 `import_markdown_with_dedupe` 导入 `notes/` → 返回 `Option<DocumentPayload>`）。
- 仅在前端新增 `consumePendingExternalOpen(): Promise<DocumentPayload | null>` 适配方法；成功返回时刷新文件树、`prepareDepartingTab()` 后 `openDocument(payload)`（或若同路径标签已存在则 `switchToTab(existing.id)`），并在 `src/i18n/messages.ts` 与 `translateStorageError` 补充双语提示。
- 在 `src-tauri/gen/android/app/proguard-rules.pro` 新增 `-keep` 规则保留 `ExternalFilePlugin` 及其 `@Command` 方法与返回/参数模型，防止 Release 包 R8 优化裁剪。

## Risks / Trade-offs

- **少数定制 ROM 将 `.md` 标记为非标准 MIME（如 `application/binary`）** → 先以 4 种主流 MIME 避免误弹选择器；如后续实机反馈特定 ROM 无法命中，再评估补充具体 MIME 或按需调整。
- **Activity 重建/配置变更导致同一 Intent 被重复读取** → `ExternalFilePlugin` 处理 Intent 后立即替换/标记已消费（例如记录标志或清空 `action`/`data`/`EXTRA_STREAM`），避免旋转屏幕或切深色模式重复导入。
- **Android 13+（API 33）废弃旧版 `getParcelableExtra(String)`** → 在 Kotlin 中按 `Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU` 分支使用类型安全的 `getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)`。
- **热启动插件事件与 WebView 生命周期竞态** → 双重保障：插件事件即时触发 + 前端 `visibilitychange`（切回 `visible`）幂等调用 `consumePendingExternalOpen()`；槽位读取即清空（take-once），避免重复处理。
- **`ACTION_VIEW` + `ACTION_SEND` 使用 `application/octet-stream` 时可能在极少数未知二进制文件菜单里看到 Nibdown** → 用户误点时会被 Kotlin 的扩展名/10 MB/UTF-8 校验安全拦截并提示双语错误，不会向 `notes/` 写入任何文件。
- **部分 Tauri Android 生成文件边界** → 不修改自动生成的 `TauriActivity.kt` / `WryActivity.kt`，全部逻辑封装在新增的 `ExternalFilePlugin.kt` 中（Tauri Plugin 自动接收 `load` 与 `onNewIntent` 回调）。
