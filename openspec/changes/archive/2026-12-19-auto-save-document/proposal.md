# Proposal

## Why

目前 Nibdown 仅支持手动显式保存（`Ctrl/Cmd+S` 或点击顶栏保存按钮），在桌面端长文写作时容易因忘记保存而产生心理负担，在移动端（iOS / Android）缺乏快捷键且后台进程随时可能被系统回收，更容易导致草稿丢失。同时，重度 Git 或静态站点用户仍可能需要手动控制落盘时机，因此需要引入默认开启、可自由切换且保证并发与竞态安全的自动保存能力。

## What Changes

- **默认开启且可持久化的自动保存开关**：在 `preferencesStore`（`nibdown.preferences.v1`）中新增 `autoSave: boolean` 偏好项，默认 `true`，桌面端与移动端共用并在会话间持久化；从关闭切换为开启时，若当前已落盘可写文档存在未保存更改，立即触发一次保存。
- **防抖自动保存与静默 Flush 生命周期**：对已落盘（`path !== null`）且非只读的文档，在内容停止变化 `1000ms` 后自动调用现有原子写入链路落盘；未命名草稿（`path === null`）与只读文档不触发自动保存。开启自动保存时，在切换文件、切换工作区、导入新笔记、重命名当前文档、关闭桌面窗口以及窗口失焦 / 移动端切后台（`blur` / `visibilitychange` 变为 `hidden`）时静默 Flush（保留 WYSIWYG 模式下 `95ms` 缓冲）；仅在手动模式、未命名文档或 Flush 失败时弹出 `UnsavedDialog` 兜底。
- **显式保存与并发竞态安全**：保留 `Ctrl/Cmd+S` 与“立即保存”菜单项，执行时取消挂起的防抖任务并立即落盘（未命名文档继续走另存为）。引入单飞串行保存队列防止并发原子写入在 Windows 上触发文件占用冲突，并改造 `documentStore.markSaved` 校验会话键与路径、不覆盖异步落盘期间产生的新输入，仅在内容完全一致时清除脏标记，保护光标与撤销栈。
- **保存失败去重提示与顶栏状态化控件（选项 1）**：自动保存失败时仅提示一次错误并切换为柔红重试态，暂停自动重试直至下次编辑或用户点击重试，保留 `isDirty = true` 与离开保护。桌面端顶栏保持右侧三控件节奏，将保存按钮升级为融合状态展示、重试与下拉菜单（`立即保存` + `自动保存` 勾选开关）的组合控件；移动端将 `自动保存` 开关收入现有 `...` 溢出菜单，并让顶栏保存图标随模式与保存状态自适应呈现。同步补齐 `zh-CN` / `en-US` 双语提示。

## Capabilities

### New Capabilities

（无新增独立能力）

### Modified Capabilities

- `markdown-editor`: 更新 `Explicit save and debounced dirty tracking`（明确显式保存会取消挂起防抖并立即 Flush、异步落盘期间的并发编辑与撤销栈安全），并新增 `Configurable automatic saving and status feedback`（默认开启的持久化开关、1000ms 防抖、未命名/只读跳过、从关切开立即保存、单飞串行写入、失败去重重试与双语顶栏状态反馈）。
- `workspace-file-management`: 更新 `Unsaved changes guard and recent history`，区分自动保存开启时已落盘可写文档的静默 Flush 放行与手动模式/未命名文档/Flush 失败时的 `UnsavedDialog` 兜底保护，保留最近工作区与文件恢复行为。

## Impact

- **状态与类型**：`src/types/preferences.ts`、`src/stores/preferencesStore.ts`、`src/types/document.ts`、`src/stores/documentStore.ts`。
- **保存与守卫逻辑**：新增 `src/hooks/useAutoSave.ts`，调整 `src/hooks/useDirtyGuard.ts`、`src/pages/editor-workspace/hooks/useWorkspaceActions.ts`、`src/pages/editor-workspace/index.tsx`。
- **界面与双语**：`src/components/ui/dropdown-menu.tsx`（新增 `DropdownMenuCheckboxItem`）、`src/components/TopBar/index.tsx`、`src/i18n/messages.ts`。
- **测试**：`src/stores/__tests__/stores.test.ts` 及新增自动保存/离开守卫单元测试。
- **后端与兼容性**：**无 Rust 后端改动**，复用既有 `save_document` / `atomic_write_text` 原子写入命令；旧版 `localStorage` 缺少 `autoSave` 字段时平滑回退为 `true`。
