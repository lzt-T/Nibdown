# Tasks

## 1. Android 清单、ProGuard 规则与原生插件

- [x] 1.1 更新 `src-tauri/gen/android/app/src/main/AndroidManifest.xml`，为 `MainActivity` 新增两组兼容微信且无 `*/*` 通配符的 `<intent-filter>`：`ACTION_VIEW`（含 `DEFAULT`、`BROWSABLE`，`scheme` 为 `content`/`file`，MIME 为 `text/markdown`、`text/x-markdown`、`text/plain`、`application/octet-stream`）与 `ACTION_SEND`（含 `DEFAULT`，不声明 `scheme`，同 4 种 MIME）；核对 XML 合法且不包含 `*/*`。
- [x] 1.2 新增 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/ExternalFilePlugin.kt`（沿用 `AppUpdaterPlugin.kt` 模式，不修改自动生成的 `TauriActivity.kt` / `WryActivity.kt`），实现：`load`（冷启动）与 `onNewIntent`（热启动）提取 URI（兼容 Android 13+ `getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)`）、查询 `OpenableColumns.DISPLAY_NAME` 并回退路径段、校验扩展名（`.md`/`.markdown`/`.txt` 及无后缀且 MIME 为文本类型的兜底）、流式读取上限 10 MB + 1 字节、严格 UTF-8 解码（剥离开头 BOM）、写入 `<cacheDir>/incoming/<uuid>.md` 暂存、清理过期残留文件、标记已消费 Intent 防配置变更重复触发、提供 `consumePending()` 命令（take-once 并返回暂存路径/文件名或结构化错误码），并在热启动时触发插件事件通知；在具备 Android SDK/NDK 的环境确认 Kotlin 文件编译通过。
- [x] 1.3 更新 `src-tauri/gen/android/app/proguard-rules.pro`，补充 `-keep` 规则保留 `io.github.nibdown.app.ExternalFilePlugin` 及其 `@Command` 方法与内部载荷模型，防止 Release 构建被 R8/ProGuard 裁剪；核对规则语法与 `AppUpdaterPlugin` 既有规则一致。

## 2. Rust 外部文件桥接、错误码与内容去重导入

- [x] 2.1 在 `src-tauri/src/error.rs` 新增结构化错误变体及稳定错误码：`UnsupportedExternalFile`（`UNSUPPORTED_EXTERNAL_FILE`）、`ExternalFileTooLarge`（`EXTERNAL_FILE_TOO_LARGE`）、`ExternalFileReadFailed`（`EXTERNAL_FILE_READ_FAILED`）；运行 `cargo test --manifest-path src-tauri/Cargo.toml` 确认编译通过。
- [x] 2.2 在 `src-tauri/src/fs/mod.rs` 新增可复用的文件名规范化（清理非法字符、`.txt` 及无后缀归一化为 `.md`）与 `import_markdown_with_dedupe(root: &Path, suggested_name: &str, content: &str)` 函数（扫描 `base_name`、`stem-1.ext`...，遇内容完全一致的已存在文件直接复用，否则原子写入下一个可用序号文件），并在同文件 `#[cfg(test)]` 中补齐单测覆盖 `.txt` 转换、非法字符清理、同名同内容去重、同名异内容递增与已有递增序列去重场景，验证 `cargo test --manifest-path src-tauri/Cargo.toml` 全部通过。
- [x] 2.3 新增 `src-tauri/src/external_open/` 模块（Android 桥接 `register_android_plugin("io.github.nibdown.app", "ExternalFilePlugin")` 与桌面端空实现）并在 `src-tauri/src/commands/document.rs` / `src-tauri/src/lib.rs` 注册插件与 `consume_pending_external_open` 命令：Android 端拉取暂存槽位、校验暂存路径位于 `<cacheDir>/incoming` 边界内、读入 UTF-8 文本后无论成败均删除暂存文件、调用 `import_markdown_with_dedupe` 导入 `notes/` 并返回 `Option<DocumentPayload>`（桌面端返回 `Ok(None)`）；验证 `cargo check --manifest-path src-tauri/Cargo.toml` 与 `cargo test --manifest-path src-tauri/Cargo.toml` 通过。

## 3. 前端存储适配、移动端冷热启动消费与双语提示

- [x] 3.1 在 `src/services/storage/storageAdapter.ts` 与 `src/services/storage/tauriStorageAdapter.ts` 新增 `consumePendingExternalOpen(): Promise<DocumentPayload | null>` 适配方法；补充/更新 `src/services/storage/__tests__/storageAdapter.test.ts` 验证错误码归一化兼容新错误码，运行 `pnpm exec vitest run src/services/storage/__tests__/storageAdapter.test.ts` 通过。
- [x] 3.2 在 `src/i18n/messages.ts` 同步新增简体中文（`zh-CN`）与英文（`en-US`）的外部文件错误提示文案（不支持的文件类型、超过 10 MB 上限、读取失败），确保两套语言键完全对齐且无类型报错。
- [x] 3.3 更新 `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`：扩展 `translateStorageError` 映射三个新错误码；在移动端 `initMobileWorkspace` + `restoreSessionForWorkspace` 完成后调用一次 `consumePendingExternalOpen()`；挂载热启动监听（插件事件触发 + `document` `visibilitychange` 切回 `visible` 时幂等消费），成功拿到 `DocumentPayload` 后刷新侧边栏文件树，若同路径标签已存在则调用 `switchToTab(existing.id)`，否则 `prepareDepartingTab()` 后 `openDocument(payload)` 并记录最近文件；验证 `pnpm exec tsc --noEmit` 通过。
- [x] 3.4 为移动端外部文件消费逻辑补齐 Vitest 单元测试（覆盖冷启动打开、重复路径激活已有标签不新建重复标签、热启动不丢弃其他标签草稿、错误码翻译展示），运行 `pnpm exec vitest run` 全部通过。

## 4. 集成校验

- [x] 4.1 运行完整本地校验：`pnpm exec tsc --noEmit`、`pnpm exec vitest run`、`cargo test --manifest-path src-tauri/Cargo.toml`，确认全部通过，并核对 `src-tauri/tauri.conf.json` 的 `app.security.csp` 未被放宽、无未预期新增依赖。
- [x] 4.2 在具备 Android SDK/NDK 的环境执行 Android 构建校验（如 `pnpm tauri android build --debug` 或 Gradle 编译任务），确认 `AndroidManifest.xml` 合并与 `ExternalFilePlugin.kt` 编译无错误。

## Workflow follow-up

- 在 Android 真机使用微信验证端到端场景：冷启动与热启动「用其他应用打开」`.md` / `.markdown` / `.txt`、微信「转发/分享」到 Nibdown、重复打开同内容文件不生成 `-1.md` 副本、修改本地文件后再次打开生成新副本不覆盖改动、误点 PDF/图片或超大文件时显示双语错误且 `notes/` 目录不被污染，以及系统打开图片/PDF 时 Nibdown 不出现在无关选择器中。
- 验证完成后评审代码并归档本变更（同步 delta specs 至主规格）。
