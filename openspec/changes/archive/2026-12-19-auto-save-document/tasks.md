# Tasks

## 1. 偏好设置与文档保存状态底座

- [ ] 1.1 在 `src/stores/preferencesStore.ts` 中新增 `autoSave: boolean` 偏好字段、`setAutoSave(enabled: boolean)` 方法与 `localStorage`（`nibdown.preferences.v1`）持久化逻辑（缺失或非布尔值时默认回退为 `true`，确保与旧版数据兼容），并补充 `src/stores/__tests__/stores.test.ts` 验证默认值、开关持久化与旧版缺省回退，运行 `pnpm exec vitest run src/stores/__tests__/stores.test.ts` 通过
- [ ] 1.2 在 `src/types/document.ts` 中新增 `DocumentSaveStatus = 'idle' | 'saving' | 'saved' | 'error'`，在 `src/stores/documentStore.ts` 中新增 `saveStatus`、`saveError` 及 `setSaveStatus` 方法（在 `openDocument`、`openUntitled`、`clearDocument` 时重置为 `'idle'` / `null`），并将 `markSaved` 改造为竞态安全实现：支持可选 `{ expectedSessionKey, expectedPath }` 校验、仅更新 `savedMarkdown` 而不覆盖 `currentMarkdown`、按 `state.currentMarkdown !== savedContent` 计算 `isDirty`，且 `updateContent` 在内容变化时将 `'error'` 复位为 `'idle'`；在 `src/stores/__tests__/stores.test.ts` 中覆盖异步落盘期间继续输入保留脏状态与新文本、会话/路径不匹配时忽略过期回调、错误态编辑复位等场景，运行 `pnpm exec vitest run src/stores/__tests__/stores.test.ts` 通过

## 2. 自动保存引擎、串行队列与离开守卫

- [ ] 2.1 新增 `src/hooks/useAutoSave.ts`，实现：已落盘可写文档 `1000ms` 防抖自动保存（跳过 `path === null` 未命名与 `readOnly` 文档）、从关闭切换为开启时对当前脏文档立即保存、单飞串行保存队列（写入中到达的新改动合并为一次后续写入，避免 Windows 上并发原子替换冲突）、显式保存/Flush 取消挂起计时器并等待队列收口（保留 WYSIWYG 模式 `95ms` 缓冲）、`window` `blur` 与 `document.visibilitychange`（`hidden`）静默 Flush、以及连续失败仅提示一次错误并暂停自动重试直至下次编辑或主动重试；新增对应单元测试（如 `src/hooks/__tests__/useAutoSave.test.ts`）使用 Vitest fake timers 验证上述行为，运行 `pnpm exec vitest run src/hooks/__tests__/useAutoSave.test.ts` 通过
- [ ] 2.2 更新 `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`：接入单飞保存/Flush 执行器，使 `handleSave`（`Ctrl/Cmd+S` 及顶栏「立即保存」）在保存前取消自动保存防抖并沿用安全 `markSaved`（未命名文档仍走 `pickSaveMarkdownPath` + `saveDocumentAs`），并在重命名当前活动文档时通过 `runWithGuard` 先静默 Flush（自动保存开启）或弹窗确认（手动模式/Flush 失败）；验证类型检查 `pnpm run typecheck` 无报错且重命名当前脏文档不会静默丢改
- [ ] 2.3 更新 `src/hooks/useDirtyGuard.ts`：支持传入 `flushIfAutoSave` 异步回调，在 `runWithGuard` 与桌面端 `onCloseRequested` 中当 `autoSave && activeDoc?.path && !activeDoc.readOnly` 时先静默 Flush（防止关窗重入），成功直接放行不弹 `UnsavedDialog`，失败或处于手动模式/未命名文档时回退弹出 `UnsavedDialog`；补充单元测试（如 `src/hooks/__tests__/useDirtyGuard.test.ts`）验证自动保存放行、失败回退弹窗与手动/未命名拦截，运行 `pnpm exec vitest run src/hooks/__tests__/useDirtyGuard.test.ts` 通过

## 3. 顶栏状态控件、开关入口与双语同步

- [ ] 3.1 在 `src/components/ui/dropdown-menu.tsx` 中新增 `DropdownMenuCheckboxItem`（沿用 `DropdownMenuRadioItem` 的 `forwardRef`、柔和天蓝选中底与钴蓝勾标风格）并导出，运行 `pnpm run typecheck` 验证类型与导出无误
- [ ] 3.2 在 `src/i18n/messages.ts` 中同步补齐 `zh-CN` 与 `en-US` 双语词条（`autoSave`、`saveNow`、`saving`、`saveFailed`、`retrySave`），运行 `pnpm run typecheck` 验证 `I18nMessages` 键完整性
- [ ] 3.3 更新 `src/components/TopBar/index.tsx` 与 `src/pages/editor-workspace/index.tsx`：桌面端右侧维持三控件节奏（自动保存开启且已落盘可写时展示轻量状态下拉按钮 `已保存` / `未保存` / `保存中...` 或柔红分裂重试按钮 `重试 | v`；手动模式、未命名或只读时保持钴蓝主分裂按钮 `保存 | v`；下拉菜单包含 `立即保存` + 快捷键提示、分隔线及 `自动保存` 勾选开关）；移动端在现有 `...` 溢出菜单加入 `自动保存` 勾选开关并让顶栏保存图标随模式与状态自适应（钴蓝保存/轻量状态/柔红重试）；在 `EditorWorkspacePage` 中接通 `useAutoSave`、`useDirtyGuard`、`useWorkspaceActions` 与 `TopBar` props，确认 `pnpm run typecheck` 通过

## 4. 整体验证与回归检查

- [ ] 4.1 运行全量单元测试 `pnpm test` 与类型构建校验 `pnpm run build`，确认全部测试通过且无 TypeScript / Vite 构建错误
- [ ] 4.2 依据 `specs/markdown-editor/spec.md` 与 `specs/workspace-file-management/spec.md` 核对桌面与移动端验收清单：默认开启与开关持久化、停笔 1000ms 自动落盘、未命名/只读不自动保存、切关到开立即保存、写入期间连续打字不丢字且保留光标与 `Ctrl+Z`、切文件/重命名/关窗/切后台静默 Flush、失败仅提示一次且可点击重试、中英双语顶栏显示一致

## Workflow follow-up

- 待所有实现与验收任务完成后，使用 `/openspec-archive-change` 同步 delta specs 至主规格并归档本变更。
