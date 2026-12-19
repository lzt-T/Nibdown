# Design

## Context

See [proposal.md](proposal.md) for motivation and scope, and the spec deltas under [specs/](specs/) for behavioral contracts.

Currently, Nibdown's document state in `src/stores/documentStore.ts` holds a single `activeDoc`, one `editorMode`, one pair of `savedMarkdown`/`currentMarkdown`, and one `docSessionKey`. Because of this coupling:
- `src/hooks/useAutoSave.ts` tracks a single debounce timer, single-flight promise, and error deduplication flag.
- `src/hooks/useDirtyGuard.ts` guards a single document whenever `runWithGuard` is invoked (including switching files in `EditorWorkspacePage` and `MobileDrawer`).
- `src/components/TopBar/index.tsx` renders the active document name inside the desktop `52px` floating-sheet header and the mobile `48px` header.
- `src/components/MarkdownEditorPane/index.tsx` (`zt-react-milkdown`, `debounceMs={80}`) and `src/components/SourceEditor/index.tsx` (CodeMirror 6, lazy-loaded) each manage their own scroll container and heading spy without saving/restoring `scrollTop`.
- `src/styles/theme.css` uses the Glazed Ceramic Studio tray/sheet system (`--nb-bg-tray`, `--nb-bg-sheet`, `hex`/`rgba` only for macOS 11+ / WebKitGTK 4.1+ / iOS 14+ / Android API 24+ compatibility).
- No Rust/Tauri backend changes are needed: `readDocument`, `saveDocument`, `saveDocumentAs`, `filterExistingPaths`, `renameEntry`, and `deleteEntry` already operate on arbitrary paths.

## Goals / Non-Goals

**Goals:**
- Provide a single-source-of-truth multi-tab document store with minimal migration blast radius for existing selectors and actions.
- Keep memory footprint and DOM layout predictable on both desktop and mobile by using a single mounted editor instance paired with per-tab snapshots.
- Isolate auto-save debounce timers, single-flight write queues, and failure deduplication strictly by tab ID.
- Match the Glazed Ceramic Studio aesthetic on desktop via tray-fused top tabs and keep mobile vertical space clean via a top-bar switcher trigger with a count badge.
- Persist and lazily restore workspace-scoped tab sessions without introducing new backend commands or npm dependencies.

**Non-Goals:**
- Split-pane / side-by-side multi-editor views.
- Temporary VS Code-style preview tabs (single click always creates or activates a permanent tab).
- Persisting unsaved untitled draft bodies to `localStorage` or disk.
- Preserving ProseMirror / CodeMirror in-memory undo history across tab switches.
- Modifying Rust/Tauri backend IPC commands or `zt-react-milkdown` internals.

## Decisions

### 1. Multi-tab state model (`src/types/document.ts`, `src/stores/documentStore.ts`)

Introduce a `DocumentTab` interface and replace the flat single-document fields with `tabs: DocumentTab[]` plus `activeTabId: string | null`:

```ts
export interface DocumentTab {
  id: string;
  path: string | null;
  name: string;
  parentDir: string;
  readOnly: boolean;
  editorMode: EditorMode;
  savedMarkdown: string;
  currentMarkdown: string;
  isDirty: boolean;
  saveStatus: DocumentSaveStatus;
  saveError: string | null;
  scrollTopWysiwyg: number;
  scrollTopSource: number;
  activeHeadingIndex: number | null;
  /** False for lazily restored tabs until read from disk on first activation */
  loaded: boolean;
  /** Incremented on content reload / source return to remount the editor cleanly */
  sessionKey: number;
  /** Snapshot captured when entering source mode to skip unnecessary WYSIWYG remounts */
  sourceEntrySnapshot: string;
  sourceReturnKey: number;
}
```

- **Path normalization helper**: Normalize separators (`/` vs `\`) and, on Windows (`navigator.platform` / userAgent), compare lowercased paths when deduplicating open tabs or matching renamed/deleted directory prefixes so `D:\notes\A.md` and `D:/notes/a.md` resolve to the same tab.
- **Tab IDs**: Generate stable monotonically increasing or random IDs (`tab-${counter}`) independent of file path so renaming a file or saving an untitled tab keeps the same tab ID and its auto-save queue entry intact.
- **Active tab selection on close**: Closing the active tab picks `tabs[closedIndex + 1]` if available, else `tabs[closedIndex - 1]`, else `null` (empty state).
- **Backward-friendly selectors**: Export small derived helpers/selectors (e.g., `selectActiveTab`) so components avoid repeating `state.tabs.find(...)` lookups. Keep store mutations accepting an explicit `tabId` for async save write-backs (`markTabSaved`, `setTabSaveStatus`, `updateTabContent`, `updateTabPathsByPrefix`, `closeTabs`, `reorderTabs`).
- **Alternative considered**: Keeping separate `documentsById` map and `tabOrder` array. Rejected for now because typical open tab counts are small (< 30) and a single `tabs: DocumentTab[]` array keeps ordering, drag-and-drop reordering, and adjacent fallback selection simpler and less prone to desync.

### 2. Bounded LRU editor keep-alive with block/line anchor fallback (`MarkdownEditorPane`, `SourceEditor`, `EditorWorkspacePage`)

Keep up to `MAX_CACHED_EDITORS = 6` recently visited loaded tab editors mounted inside `<main>` (positioned `absolute inset-0`, hidden tabs styled with `visibility: hidden`, `pointer-events: none`, and `inert`) so switching between active tabs is instantaneous with zero remount flash, preserving expanded `content-visibility: auto` blocks, exact scroll position, and in-memory undo history.

- **Stable DOM order**: Render cached slots sorted by stable `tab.id` so drag-reordering tabs or updating the LRU queue never moves cached DOM nodes (which would reset scroll positions).
- **Active-tab isolation**: Pass `isActive` to `MarkdownEditorPane` and `SourceEditor` so hidden editors suppress `onActiveHeadingChange` updates, and blur the departing editor before switching so floating selection toolbars/slash menus dismiss cleanly.
- **Eviction fallback (block/line anchor snapshots)**:
  - Extend `EditorNavigationHandle` (`src/services/markdown/outline.ts`) with `getScrollTop()`, `getScrollSnapshot()`, and `setScrollTop(top)`.
  - Before evicting a tab past the 6-editor cap (or switching away), capture an `EditorScrollSnapshot` recording top-level `.ProseMirror` child `blockIndex` + `blockOffset` (WYSIWYG) or 1-based `topLine` + `blockOffset` (source). When an evicted tab is reopened later, restore it via `MutationObserver`/`ResizeObserver` convergence (resisting `content-visibility: auto` height estimation drift).
- **Capturing pending WYSIWYG edits on fast tab switch**:
  - `zt-react-milkdown` runs `debounceMs={80}` internally. Because LRU keep-alive prevents immediate unmount, typing edits flush naturally; when leaving a tab after very recent input, `useWorkspaceActions` still applies a micro-flush guard before triggering background auto-save flush.
- **Alternative considered**: Pure single-instance remounting for every tab switch. Rejected after real-world testing showed visible white-frame flashes when remounting heavy code-block-rich documents with `content-visibility: auto`.

### 3. Per-tab isolated auto-save scheduler (`src/hooks/useAutoSave.ts`)

Replace the single set of refs (`timerRef`, `inFlightRef`, `queuedFollowUpRef`, `queuedTriggerRef`, `notifiedErrorRef`) with a `Map<string, TabSaveRuntime>` keyed by `tabId`.

- **Per-tab isolation**:
  - Editing tab A schedules only tab A's 1000 ms debounce timer.
  - Switching from tab A to tab B cancels nothing on tab A; if `autoSave` is enabled and tab A is disk-backed, writable, and dirty, switching triggers `flushTabAutoSave(tabA.id)` in the background without awaiting it before activating tab B.
  - Each tab runs at most one in-flight disk write at a time, coalescing edits made during its write into a single follow-up write on that tab.
  - Error deduplication (`notifiedError`) is stored per tab runtime and reset when that tab's `currentMarkdown` changes or when explicitly retried.
  - When `markTabSaved` completes asynchronously, guard against stale writes using `tabId`, `expectedSessionKey`, and `expectedPath` so a save started before a rename or reload cannot overwrite newer state.
- **Bulk operations**:
  - `saveNow(tabId?)`: defaults to `activeTabId`; handles untitled `saveUntitledAs` safely targeting that exact `tabId`.
  - `flushTabsAutoSave(tabIds)`: flushes eligible dirty disk-backed writable tabs concurrently across distinct tabs (still single-flight per tab) and returns per-tab success results.
  - `cancelPendingAutoSave(tabIds)`: used before deleting files/directories so pending timers never race with deletion.
  - Toggling `autoSave` from `false` to `true`, window `blur`, and `visibilitychange === 'hidden'` trigger `flushTabsAutoSave` for all currently dirty disk-backed writable tabs.
- **Cleanup**: Removing/closing a tab clears its debounce timer and deletes its runtime entry once no write is in flight (or marks it cancelled so post-close completions are ignored).

### 4. Single- and multi-tab dirty guard (`src/hooks/useDirtyGuard.ts`, `src/components/UnsavedDialog/index.tsx`)

Generalize `runWithGuard` to accept an optional target scope:
- `runWithGuard(action, options?: { targetTabIds?: string[] })`
  - When `targetTabIds` is provided (e.g., closing a single tab, `Close Others`, `Close to the Right`, renaming an affected file/folder), inspect only those tabs.
  - When omitted (e.g., `Close All`, switching workspace, closing desktop window, restarting to install an update), inspect all tabs.
- **Guard flow**:
  1. Filter targeted tabs to those with `isDirty || saveStatus === 'saving'`.
  2. If none, execute `action()` immediately.
  3. If `autoSave` is enabled, silently flush all dirty disk-backed writable tabs in the target set via `flushTabsAutoSave`.
  4. Re-check the target set: any remaining dirty tabs (untitled drafts, manual mode tabs, or tabs whose flush failed) open `UnsavedDialog` with `dirtyTabs: Array<{ id: string; name: string }>`.
  5. Clicking **Save & Continue** saves all remaining dirty tabs sequentially (stopping on user-cancelled Save As or write failure so the dialog remains open without data loss); **Discard** proceeds with `action()`; **Cancel** aborts.
- **Dialog presentation**: When `dirtyTabs.length === 1`, display the existing concise single-document message with `{name}`. When `dirtyTabs.length > 1`, show the count and a compact scrollable filename list inside `AlertDialogDescription`.

### 5. Desktop tray-integrated tab bar & TopBar slimming (`src/components/DocumentTabBar/`, `src/components/TopBar/index.tsx`, `src/styles/theme.css`)

```
+----------+-------------------------------------------------------+
| Sidebar  | [CSS.md * x]  HTML.md x  JS.md x            [v] [+]  |  <- bg-tray (38px), active bg-sheet fused below
|          | +---------------------------------------------------+ |
|          | | [<][Dir][File] 前端/ | 阅读写作|源码 | 已保存 ... | |  <- bg-sheet TopBar (48px-52px), no duplicate title
|          | +---------------------------------------------------+ |
|          | |                  Editor Canvas                    | |
+----------+-------------------------------------------------------+
```

- **Layout integration** in `EditorWorkspacePage`:
  - Wrap the desktop right pane in a vertical flex column (`py-2.5 pr-2.5 pl-0` when sidebar open, `p-2.5` when collapsed) containing:
    1. `DocumentTabBar` (rendered only when `tabs.length > 0`; `h-[36px]` or `h-[38px]` flush directly on top of the sheet).
    2. The floating sheet (`rounded-sheet`, switching top-left radius cleanly or using `rounded-b-sheet rounded-tr-sheet` when tabs are shown so the active tab merges into the sheet with zero double seam).
  - Visual fusion detail: the active tab uses `bg-sheet`, `border-x border-t border-border`, a bottom mask overlapping the sheet's `1px` top border (`mb-[-1px] relative z-10`), and rounded top corners (`rounded-t-[10px]`). Inactive tabs sit directly on `bg-tray` with hover fill `bg-hover`, subtle vertical separators between adjacent inactive tabs, and `max-w-[200px] min-w-[100px]`.
  - Use strictly `hex`/`rgba` tokens from `src/styles/theme.css` so light/dark themes and older WebViews render cleanly.
- **Interactions inside `DocumentTabBar`**:
  - Left click activates tab (if `loaded === false`, triggers lazy disk read).
  - Middle click (`onAuxClick` with `button === 1` + `onMouseDown` prevent default auto-scroll) closes the tab via the guarded close flow.
  - Trailing close `×` button (always visible on active tab, visible on hover for inactive tabs, replaced by the cobalt unsaved dot when `isDirty` and not hovered so dirty state is never hidden).
  - Read-only indicator icon/badge tooltip on read-only tabs.
  - Native HTML5 drag-and-drop (`draggable`, `onDragStart`, `onDragOver`, `onDrop`) to reorder tabs within the strip—zero external drag libraries needed.
  - Horizontal wheel scrolling (`onWheel` mapping vertical `deltaY` to `scrollLeft` when `scrollWidth > clientWidth`) and `scrollIntoView({ block: 'nearest', inline: 'nearest' })` whenever `activeTabId` changes.
  - Right-click Radix `ContextMenu` with `Close`, `Close Others`, `Close to the Right`, `Close All` (disabling inapplicable items such as `Close Others` when only 1 tab is open or `Close to the Right` on the last tab).
  - Trailing pinned action zone (does not scroll away): open-documents `DropdownMenu` listing all tabs (with active highlight, unsaved dot, and per-item close) and `+` button triggering `handleCreateNoteTrigger`.
- **Desktop `TopBar` slimming**:
  - Pass `hideDocTitle={tabs.length > 0}` (or derive on desktop) so when tabs are visible, the header omits the duplicate `13.5px` filename and shows only the subtle parent directory subtitle (and read-only badge when applicable) beside the navigation/file buttons. On empty state (`tabs.length === 0`), keep displaying `Nibdown`.

### 6. Mobile open-documents switcher (`src/components/MobileTabSwitcher/`, `src/components/TopBar/index.tsx`)

- Do not render `DocumentTabBar` on mobile (`isMobile === true`).
- Upgrade the mobile `TopBar` document title area into a clickable button showing the active document name, dirty dot (if active tab is dirty), and a compact count pill (`tabs.length`, e.g., `bg-surface text-muted-foreground rounded-full px-1.5 text-[11px] font-medium tabular-nums`).
- Clicking opens `MobileTabSwitcher` built with the existing Radix `Sheet` (`side="bottom"` with `max-h-[70dvh]` and `pb-[env(safe-area-inset-bottom,0px)]`).
- Inside the sheet: header with title (`openDocumentsTitle`) and `+ New Note` button, followed by a clean vertical list of open tabs showing filename, optional parent label, active cobalt capsule highlight, unsaved cobalt dot, read-only badge, and a trailing close button (calling guarded close). Tapping a row activates that tab and closes the sheet.

### 7. Workspace-scoped tab session persistence (`src/types/preferences.ts`, `src/stores/preferencesStore.ts`, `useWorkspaceActions.ts`)

Add an optional field to `PersistedPreferences` (`nibdown.preferences.v1`):

```ts
export interface PersistedTabSession {
  /** Ordered absolute paths of disk-backed open tabs (untitled tabs excluded) */
  openPaths: string[];
  /** Active tab path if present in openPaths */
  activePath: string | null;
  /** Timestamp for LRU pruning */
  updatedAt: number;
}
```

- Store `tabSessions: Record<string, PersistedTabSession>` keyed by normalized workspace root path, using a reserved key `'__standalone__'` when no workspace folder is open.
- Bound size to `MAX_TAB_SESSIONS = 12` (prune oldest `updatedAt` entries) and `MAX_TABS_PER_SESSION = 30`.
- Exclude untitled documents (`path === null`).
- **Restore flow** (desktop startup & `openWorkspaceFolder`, plus mobile sandbox bootstrap):
  1. Look up `tabSessions[sessionKey]` (skip on desktop startup when `takePendingOpenFile()` returns an external file—or restore session and also open/activate the pending file tab so neither is lost; see below).
  2. Call existing `tauriStorageAdapter.filterExistingPaths(session.openPaths)` to discard moved/deleted files.
  3. If at least one path remains:
     - Populate `tabs` with placeholder metadata derived from path (`loaded: false`) and set `activeTabId` to the matching `activePath` (or the first remaining path).
     - Immediately `readDocument` for the active tab and mark it `loaded: true`.
     - If startup also has a `pendingFile`, open/activate it as a tab alongside the restored session.
     - On subsequent `activateTab(tabId)`, if `!tab.loaded && tab.path`, read from disk and populate content; if reading fails (e.g., permission revoked between check and read), toast the error and remove the unreadable tab or fall back gracefully.
  4. If no valid paths remain, keep existing fallback: open `findFirstMarkdownPath(tree)` for workspace folders, or stay in empty state when none exists.
- **Persistence trigger**: Save the session snapshot whenever `tabs` (paths/order) or `activeTabId` changes (excluding content keystrokes so editing does not serialize JSON to `localStorage` on every keypress). Guard against overwriting the saved session during the initial empty state before bootstrap completes.

### 8. Keyboard shortcuts & bilingual i18n (`src/hooks/useKeyboardShortcuts.ts`, `src/i18n/messages.ts`)

| Shortcut | Action | Collision Check |
| --- | --- | --- |
| `Ctrl/Cmd+W` | Guarded close active tab | Calls `preventDefault()` to stop Tauri/WebView closing window; unused by Milkdown/CodeMirror |
| `Ctrl+Tab` | Next tab (wrap-around) | Uses `event.ctrlKey` directly (macOS also uses `Ctrl+Tab` for tabs) |
| `Ctrl+Shift+Tab` | Previous tab (wrap-around) | Avoids macOS `Cmd+Shift+Tab` app switcher |
| `Ctrl/Cmd+1`–`8` | Jump to 1-based tab index if present | Safe in `modShift` mode |
| `Ctrl/Cmd+9` | Jump to last open tab | Standard browser/editor convention |

Add synchronized `zh-CN` / `en-US` keys to `I18nMessages` for: tab close/close-others/close-right/close-all, open documents list/switcher, tab count aria-label, multi-document unsaved dialog title/description, new tab tooltip, and lazy-load tab error fallback.

## Risks / Trade-offs

- **[Risk] Losing ProseMirror/CodeMirror in-memory undo stack on tab switch** → *Trade-off accepted*: Single-instance rendering keeps memory low and avoids `content-visibility` bugs in hidden editors. In-memory edits and dirty status remain fully preserved. Document this trade-off clearly in code comments if relevant.
- **[Risk] Fast typing + immediate tab switch within Milkdown's 80 ms debounce window** → *Mitigation*: Track a lightweight `lastWysiwygInputAt` timestamp or flush callback inside `MarkdownEditorPane` so switching tabs immediately after typing either flushes the pending editor markdown synchronously or defers unmount briefly (≤ 95 ms) when an unsaved WYSIWYG flush is pending; `SourceEditor` emits synchronously via CodeMirror `updateListener`, so it is unaffected.
- **[Risk] Windows case-insensitive paths and mixed slashes (`\` vs `/`)** → *Mitigation*: Centralize a pure `normalizeDocPathKey(path)` helper in `documentStore.ts` (or a small shared utility) and use it consistently for deduplication, session key lookup, rename prefix updates, and delete prefix matching.
- **[Risk] `Ctrl+W` / `Ctrl+Tab` intercepted by host WebView2 / WKWebView / WebKitGTK** → *Mitigation*: Register the listener in the capture phase (`window.addEventListener('keydown', handler, { capture: true })`) and call `event.preventDefault()` when at least one tab is open so the active tab closes instead of the host window.
- **[Risk] Persisted session overwritten by empty state during startup or workspace switch** → *Mitigation*: Only persist tab sessions after bootstrap completes and during user-initiated tab mutations (open/close/reorder/activate/rename), not blindly from a cold-start `tabs: []` render.
- **[Risk] Legacy `localStorage` compatibility (`nibdown.preferences.v1`)** → *Mitigation*: Treat missing or malformed `tabSessions` as `{}` inside `loadPersistedPreferences()`, preserving all existing preferences (`theme`, `locale`, `autoSave`, `autoCheckUpdate`, `skippedUpdateVersion`, `recentWorkspaces`, `recentFiles`).
