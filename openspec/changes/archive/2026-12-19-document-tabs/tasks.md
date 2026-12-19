# Tasks

## 1. Multi-tab Types, Store, and Session Persistence

- [x] 1.1 Add `DocumentTab` in `src/types/document.ts` and `PersistedTabSession` in `src/types/preferences.ts` with concise Chinese comments, and verify TypeScript compilation passes without errors.
- [x] 1.2 Refactor `src/stores/documentStore.ts` to manage `tabs` and `activeTabId` with path normalization deduplication, permanent-tab opening, lazy-load placeholders, per-tab content/mode/scroll/heading/save-status updates, adjacent fallback on close, reordering, and prefix-based rename/delete updates; verify `selectActiveTab` and all mutations work via unit tests.
- [x] 1.3 Extend `src/stores/preferencesStore.ts` to persist workspace-scoped `tabSessions` (keyed by normalized workspace root or `'__standalone__'`, excluding untitled drafts, capped at 12 sessions / 30 tabs per session, defaulting to `{}` for legacy `nibdown.preferences.v1` data); verify persistence, LRU pruning, and legacy compatibility in `src/stores/__tests__/stores.test.ts`.

## 2. Per-tab Auto-Save, Dirty Guard, and Workspace Lifecycle Sync

- [x] 2.1 Refactor `src/hooks/useAutoSave.ts` to isolate debounce timers, single-flight serialized write queues, and error deduplication in a per-tab `Map`, supporting `saveNow(tabId?)`, `flushTabsAutoSave(tabIds)`, `cancelPendingAutoSave(tabIds)`, auto-save toggle-on bulk flush, and blur/visibilitychange bulk flush; update and pass `src/hooks/__tests__/useAutoSave.test.ts` covering concurrent tabs, stale write guards, background flush on tab switch, and failure deduplication.
- [x] 2.2 Generalize `src/hooks/useDirtyGuard.ts` to accept `{ targetTabIds?: string[] }`, silently flush targeted dirty disk-backed writable tabs when auto-save is enabled, and pass remaining dirty tabs (`Array<{ id: string; name: string }>`) to `UnsavedDialog`; update `src/components/UnsavedDialog/index.tsx` to display single-document and multi-document summaries, and verify single/multi-tab guard flows in `src/hooks/__tests__/useDirtyGuard.test.ts`.
- [x] 2.3 Update `src/pages/editor-workspace/hooks/useWorkspaceActions.ts` to open/activate tabs without prompting on tab switch, trigger background flush on departing dirty tabs when auto-save is enabled, synchronize tab paths/names on rename (including parent directory rename), cancel pending auto-saves and close affected tabs on delete, handle external/pending file opening alongside restored tabs, and restore persisted workspace sessions lazily via `filterExistingPaths` (falling back to the first workspace file or empty state); verify rename/delete/restore/fallback behavior manually or with targeted unit tests.

## 3. Editor Scroll Restoration and Desktop Shortcuts

- [x] 3.1 Extend `EditorNavigationHandle` in `src/services/markdown/outline.ts` and implement `getScrollTop()` / `setScrollTop(top)` in `src/components/MarkdownEditorPane/index.tsx` and `src/components/SourceEditor/index.tsx` (with layout-expansion retry for WYSIWYG `content-visibility: auto`), plus track recent WYSIWYG input to guard against losing edits inside the 80 ms debounce window on rapid tab switches; verify switching between scrolled WYSIWYG and source tabs restores each tab's mode, scroll position, and active outline heading.
- [x] 3.2 Extend `src/hooks/useKeyboardShortcuts.ts` in capture phase to support `Ctrl/Cmd+W` (guarded close active tab), `Ctrl+Tab` / `Ctrl+Shift+Tab` (wrap-around cycling), and `Ctrl/Cmd+1`–`9` (jump to index / last tab) without colliding with `Ctrl/Cmd+S`, `Ctrl/Cmd+O`, `Ctrl/Cmd+Shift+L`, or `zt-react-milkdown` `modShift` shortcuts; verify shortcuts behave properly when tabs are open and when empty.

## 4. Desktop Tray-Integrated Tab Bar and TopBar Adaptation

- [x] 4.1 Add synchronized `zh-CN` and `en-US` i18n keys in `src/i18n/messages.ts` for tab actions (`Close`, `Close Others`, `Close to the Right`, `Close All`), open-documents dropdown/switcher labels, tab count aria-labels, multi-document unsaved dialog copy, new-tab tooltip, and lazy-load error messages; verify both locales cover identical keys with no TypeScript errors.
- [x] 4.2 Create `src/components/DocumentTabBar/index.tsx` (tray-background strip above the floating sheet with active tab fusion, cobalt unsaved dot, read-only indicator, hover/active close button, middle-click close, native HTML5 drag-and-drop reordering, wheel horizontal scroll, active-tab auto-scroll into view, Radix `ContextMenu` bulk close actions, pinned open-documents `DropdownMenu`, and trailing `+` button), styled strictly with `hex`/`rgba` Glazed Ceramic Studio tokens in `src/styles/theme.css`; verify light and dark themes render cleanly with zero seam between the active tab and sheet.
- [x] 4.3 Update desktop `src/components/TopBar/index.tsx` to omit the duplicate large document title when tabs are visible while keeping parent-directory subtitle, read-only badge, mode switcher, and active-tab save controls; wire `DocumentTabBar`, scroll capture/restore, and session persistence guards into `src/pages/editor-workspace/index.tsx`, keeping the tab bar visible for single-tab states and hidden on empty state; verify desktop switching, closing, reordering, and empty-state transitions.

## 5. Mobile Open-Documents Switcher

- [x] 5.1 Create `src/components/MobileTabSwitcher/index.tsx` using Radix `Sheet` (`side="bottom"`, safe-area padding) listing open tabs with active cobalt highlight, parent label, unsaved dot, read-only badge, per-tab close button, and `+ New Note` button; verify switching, closing, and creating notes work cleanly on narrow viewports.
- [x] 5.2 Update mobile `src/components/TopBar/index.tsx` and `src/pages/editor-workspace/index.tsx` to hide `DocumentTabBar` on mobile and turn the mobile top-bar document title into a clickable switcher trigger with an open-tab count badge; verify no horizontal tab strip appears on mobile and tap targets remain accessible.

## 6. Design Docs Sync and Final Integration Verification

- [x] 6.1 Update `DESIGN.md` to document the desktop tray-integrated tab bar, slimmed desktop `TopBar`, and mobile open-documents switcher consistent with the Glazed Ceramic Studio design system; verify no outdated single-document top-bar wording remains.
- [ ] 6.2 Run the project's TypeScript check, Vitest unit test suite, and build verification (after user authorizes running `package.json` scripts or via direct verification) and manually verify desktop/mobile tab flows across light and dark themes plus `zh-CN` / `en-US` locales.
