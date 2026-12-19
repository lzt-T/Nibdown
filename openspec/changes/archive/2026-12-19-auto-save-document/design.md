# Design

## Context

Nibdown 当前为纯显式保存架构（见 `proposal.md` - Why）：
- `documentStore` 的 `markSaved(savedContent, nextMeta)` 会同时覆写 `savedMarkdown` 与 `currentMarkdown` 并直接将 `isDirty` 置为 `false`，在手动停手保存场景下可用，但在连续打字的自动保存场景下会产生“吞字/误清脏标记”竞态。
- 桌面端与移动端共用 `useWorkspaceActions.handleSave`，WYSIWYG 模式下 `zt-react-milkdown` 内部存在 `80ms` 防抖，因此保存前会等待 `95ms` 确保最新序列化输出已进入 `documentStore`。
- Rust 后端 `atomic_write_text` 已使用 `NamedTempFile::new_in` -> `sync_all()` -> `persist()` 保证单次写入原子性，但在 Windows 上若并发执行两次 `persist` 替换同一目标文件，容易引发文件占用/共享冲突错误。
- `preferencesStore` 已通过 `localStorage`（`nibdown.preferences.v1`）持久化 `theme`、`locale`、`recentWorkspaces` 与 `recentFiles`；`TopBar` 在桌面端右侧固定为 `[主题] [语言] [保存]` 三控件节奏，在移动端已具备 `...` 溢出菜单。
- `src/components/ui/dropdown-menu.tsx` 目前封装了 `DropdownMenuRadioItem`，尚未导出 `DropdownMenuCheckboxItem`。

## Goals / Non-Goals

**Goals:**
- 在不改动 Rust 后端的前提下，实现默认开启、可持久化切换、跨桌面与移动端一致的自动保存链路。
- 保证异步落盘期间连续输入不丢字、不跳光标、不破坏撤销栈（`Ctrl+Z`），并避免并发原子写入冲突。
- 在自动保存开启时，让切文件、切工作区、导入笔记、重命名当前文件、关窗与切后台尽可能静默落盘无弹窗打断，同时在失败或未命名文档时稳健回退至 `UnsavedDialog`。
- 保持晴空釉瓷（Glazed Ceramic Studio）顶栏克制节奏，提供清晰的双语保存状态与重试反馈。

**Non-Goals:**
- **不包含外部文件变更监听与冲突合并（mtime / fs watcher）**：本变更假设单应用独占编辑当前文档；后续如有强需求再独立设计冲突检测提案。
- **不引入新的 Rust 命令或后端持久化格式**：继续使用既有 `save_document` / `atomic_write_text` 与前端 `localStorage`。
- **不为未命名文档自动创建临时草稿文件或静默弹窗另存为**：未命名文档保持显式保存语义。

## Decisions

### 1. 默认开启 + 持久化开关（方案 A）
- 在 `PersistedPreferences` 中新增 `autoSave: boolean`，解析 `localStorage` 时仅当 `parsed.autoSave === false` 才关闭，缺省或非法值一律回退为 `true`，确保老版本用户升级后无缝获得默认开启体验且不破坏已有偏好数据。
- 从关闭切换为开启（`false -> true`）时，若当前文档已落盘、非只读且 `isDirty === true`，立即调用一次保存。
- **备选方案**：始终开启无开关（极简但对 Git / 静态站高频监听目录用户不够友好）；桌面默认关、移动端默认开（增加双端认知分裂）。故选择统一默认开启并提供开关。

### 2. 防抖间隔与生命周期 Flush 策略
- 统一采用 **1000ms 防抖**：对 `zt-react-milkdown` 自身 `80ms` 防抖而言有充足余量，避免长文输入时频繁 `sync_all()` 和触发网盘/构建工具抖动，同时停笔 1 秒即可落盘足够安心。
- 触发静默 Flush 的时机：
  - 主动导航/变更：切文件、切工作区、导入外部笔记、重命名当前文件（若重命名对象是当前活动文档）、桌面端 `onCloseRequested` 关窗。
  - 环境退后台：`window` `blur` 事件及 `document.visibilitychange` 变为 `'hidden'`（重点兜底移动端切 App 被系统回收）。
- Flush 时若处于 `wysiwyg` 模式，沿用既有 `95ms` 缓冲等待编辑器最新序列化输出后再读取 `currentMarkdown` 并执行写入。
- 在 `useDirtyGuard.runWithGuard(action)` 与 `onCloseRequested` 中统一判断：
  - 当 `!isDirty`：直接放行。
  - 当 `autoSave && activeDoc?.path && !activeDoc.readOnly`：先执行静默 Flush（不弹 `UnsavedDialog`），若返回 `true` 则直接放行；若失败（如权限被撤销、磁盘满），则弹出 `UnsavedDialog` 兜底让用户重试、放弃或取消。
  - 其他情况（手动模式、`path === null` 未命名文档）：直接弹 `UnsavedDialog`。

### 3. 单飞串行保存队列（Single-Flight Queue）
- 在 `useAutoSave`（或协调 `handleSave` 的共享执行器）内部维护 `inFlightPromiseRef` 与 `queuedRef`：
  - 任意时刻最多只有一次 `tauriStorageAdapter.saveDocument` IPC 调用在执行。
  - 若写入进行中又有新的保存请求（来自防抖到期、`Ctrl+S` 或 Flush），标记 `queuedRef = true` 并复用当前等待链路；当前写入完成后若仍满足可写且 `currentMarkdown !== savedMarkdown`，立即串行补写最新快照一次。
  - 显式保存 / Flush 会先 `clearTimeout` 取消挂起的自动保存防抖计时器，再进入队列并等待所有挂起写入结束（或遇错终止）返回最终 boolean 结果。
- **原因**：彻底避免 Windows 下两次 `NamedTempFile::persist` 并发命中同一文件导致共享违规错误，并保证 Flush 返回 `true` 时磁盘一定包含最新内容。

### 4. 竞态安全的 `documentStore.markSaved` 与保存状态字段
- 在 `src/types/document.ts` 增加 `DocumentSaveStatus = 'idle' | 'saving' | 'saved' | 'error'`。
- 在 `documentStore` 中新增 `saveStatus` 与 `saveError: string | null`（切换文档、新建未命名文档或清空文档时重置为 `'idle'` / `null`）。
- 调整 `markSaved` 签名支持可选上下文校验参数 `{ expectedSessionKey?: number; expectedPath?: string | null }`：
  - 若传入 `expectedSessionKey` 且与当前 `state.docSessionKey` 不一致，或传入 `expectedPath` 且与当前 `state.activeDoc?.path` 不一致，则忽略此次过时回调，防止切文件后旧文档保存结果污染新文档状态。
  - **不再**用 `savedContent` 覆写 `currentMarkdown`（仅当显式另存为需要同步路径元数据时更新 `activeDoc`）；仅更新 `savedMarkdown: savedContent`，并计算 `isDirty: state.currentMarkdown !== savedContent`。
  - 当 `isDirty` 为 `false` 时置 `saveStatus: 'saved'`、`saveError: null`；若落盘期间用户又输入了新字（`isDirty` 仍为 `true`），保留脏状态并继续交给队列补写。
  - 在 `updateContent` 中，只要内容相对 `savedMarkdown` 发生新变化，就将 `saveStatus` 从 `'error'` 复位为 `'idle'`（允许下一次防抖重新尝试保存）。
- **注意**：`save_document` 完成后不重新挂载编辑器，也不向编辑器派发受控 value 回写，因此光标位置与 `Ctrl+Z` 撤销栈完全不受影响。

### 5. 自动保存失败去重策略
- 自动保存路径失败时，仅在本次连续失败周期的首次错误弹出一次 `toast.error`（手动点击保存/重试或 `Ctrl+S` 失败时仍直接提示），设置 `saveStatus: 'error'` 与 `saveError`，保留 `isDirty = true`。
- 处于 `'error'` 状态时暂停定时器自动重试，防止磁盘满/只读异常期间每秒无限报错刷屏；直到用户继续编辑或主动点击顶栏重试按钮 / `Ctrl+S` 时才重新触发保存。

### 6. 顶栏交互与视觉整合（选项 1）
- 在 `src/components/ui/dropdown-menu.tsx` 新增 `DropdownMenuCheckboxItem`（样式与既有 `DropdownMenuRadioItem` 保持同一套晴空釉瓷勾标与柔底视觉语言，透传 `forwardRef`）。
- **桌面端 `TopBar` 右侧**（维持 3 控件节奏）：
  - 当存在活动文档且 `autoSave && docPath && !readOnly` 时：
    - `'error'` 态：柔红（`destructive` / `bg-danger-soft`）分裂控件，左侧为「重试」触发立即保存，右侧小箭头展开下拉菜单。
    - 其余态（`idle` / `saving` / `saved`）：轻雾/幽灵态下拉触发按钮，展示对应图标与简洁文字（`保存中...`、`未保存`、`已保存`）+ 下拉箭头，降低写作视觉干扰；当 `isDirty` 为 `true` 时标题旁既有钴蓝圆点同步可见。
  - 当 `!autoSave`、`!docPath`（未命名文档）或 `readOnly` 时：
    - 维持现有钴蓝主按钮视觉（`!isDirty || readOnly` 时禁用主按钮侧），通过右侧分割箭头仍可随时打开下拉菜单切换「自动保存」开关（`readOnly` 时允许开关偏好但不执行保存）。
  - 下拉菜单内容：`立即保存`（附 `Ctrl+S` / `⌘S` 提示） + 分隔线 + `自动保存`（`DropdownMenuCheckboxItem`）。
- **移动端 `TopBar`**：
  - 在现有 `...` 溢出菜单中新增 `自动保存`（`DropdownMenuCheckboxItem`），位于导入/导出分组之后、外观主题/界面语言分组之前。
  - 顶栏右侧保存图标按钮：手动模式或未命名文档维持钴蓝实心主图标按钮；自动保存开启且正常时切换为轻量的状态图标（如 `Check` / 旋转 `Loader2` / `Save`，禁用重复点击）；失败态切换为柔红告警重试图标按钮（`AlertCircle` / `RotateCw`）。
- **双语词条（`src/i18n/messages.ts`）**：同步补齐 `autoSave`、`saveNow`、`saving`、`saveFailed`、`retrySave`（`zh-CN` / `en-US` 一等公民同步）。

### 7. 重命名当前文档与删除当前文档协同
- `useWorkspaceActions.handleFileModalSubmit` 在重命名**当前活动文档**之前，原本是直接 `renameEntry` 再 `loadDocumentByPath`（会丢弃未保存修改）。接入 `runWithGuard` 后：开启自动保存时先静默 Flush 再重命名并重新加载；手动模式或 Flush 失败时弹 `UnsavedDialog` 确认。
- 删除当前文档本身属于显式破坏性确认操作，不强制先自动保存即将被删除的文件；但需在删除前取消挂起的自动保存计时器（由 `clearDocument` 触发会话键变更，自然作废过期回调）。

## Risks / Trade-offs

- **[Risk] 外部工具修改磁盘文件可能被静默覆盖** → **Mitigation**: 本变更已在 Non-Goals 中明确暂不包含外部 `mtime`/watcher 检测；用户在使用外部 Git 切换分支等高频外部变更场景下，可随时通过顶栏下拉菜单临时关闭「自动保存」。
- **[Risk] 移动端强杀或快速切后台时异步 IPC 未必来得及完成** → **Mitigation**: 同时监听 `visibilitychange`（`hidden`）与 `blur` 立即触发 Flush，再加上编辑停笔 `1000ms` 自动落盘，将丢稿窗口压到最小；不承诺极端强杀下的绝对零丢失。
- **[Risk] 频繁 `sync_all()` 在低速盘或云同步目录可能引起轻微 I/O 抖动** → **Mitigation**: `1000ms` 防抖合并高频按键 + 单飞队列避免并发落盘；若用户受影响可直接关闭自动保存。
- **[Risk] `useDirtyGuard` 在关窗回调里异步 Flush 期间可能收到二次关窗事件** → **Mitigation**: 在 Flush 执行中用 ref 标记防止重入重复发起，并始终在 `allowCloseRef` 置位后才调用 `win.close()`。
- **[Risk] 单元测试模拟 `blur`/`visibilitychange` 与假定时器时与 WYSIWYG 95ms 延迟耦合** → **Mitigation**: 在 `useAutoSave` 中明确常量（如 `AUTO_SAVE_DEBOUNCE_MS = 1000`、`WYSIWYG_FLUSH_DELAY_MS = 95`）并合理组织回调依赖，使核心队列与防抖逻辑可被 Vitest 精确验证。

## Migration Plan

- `preferencesStore` 加载 `nibdown.preferences.v1` 时对缺失的 `autoSave` 字段默认回退为 `true`，无需数据迁移脚本或版本号升级。
- 回滚策略：移除前端自动保存钩子与顶栏菜单开关即可无损回退，因为磁盘 `.md` 文件格式与 Rust 后端完全未变更。
