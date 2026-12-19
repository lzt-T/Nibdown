# Proposal

## Why

Nibdown currently maintains only a single active document (`activeDoc`) in `useDocumentStore`. Clicking another note in the sidebar replaces the current document immediately (and prompts for unsaved changes when auto-save is disabled), which makes cross-referencing or switching back and forth between multiple notes inconvenient. Introducing multi-tab document management lets users keep multiple notes open concurrently and switch between them smoothly without interrupting reading or writing flow.

## What Changes

- **New multi-tab document model**: Replace the single-document state with a multi-tab state that keeps per-tab metadata, content, saved snapshot, dirty flag, save status, editor mode (`wysiwyg` / `source`), scroll positions, active heading index, and lazy-load status. Clicking a file in the sidebar tree or opening a file opens a permanent tab immediately (or activates the existing tab if already open); no temporary preview tabs are used.
- **Desktop tray-integrated tab bar (top-level fused tabs)**: Place a tray-background tab bar above the desktop floating editor sheet so the active tab visually fuses with the glazed porcelain/night-glaze sheet below. Remove the redundant large document title from the desktop `TopBar` while keeping parent-directory subtitle, read-only badge, mode switcher, and save controls. Keep the tab bar visible whenever at least one document is open (even a single tab) to prevent vertical layout shift, and hide it on the empty state. Support click to switch, close button, middle-click close, drag-and-drop reordering, context menu (`Close`, `Close Others`, `Close to the Right`, `Close All`), horizontal scrolling with mouse-wheel support, overflow open-documents dropdown, trailing `+` new-note button, unsaved cobalt dot, and read-only indicator.
- **Desktop tab keyboard shortcuts**: Add `Ctrl/Cmd+W` (close active tab), `Ctrl+Tab` / `Ctrl+Shift+Tab` (cycle next/previous tab), and `Ctrl/Cmd+1`–`9` (jump to tab by position), avoiding collisions with `zt-react-milkdown` `modShift` shortcuts and existing `Ctrl/Cmd+S`, `Ctrl/Cmd+O`, and `Ctrl/Cmd+Shift+L` shortcuts.
- **Mobile open-documents switcher**: Reuse the same multi-tab store on mobile without rendering a horizontal tab strip. Turn the mobile top-bar document title into a clickable trigger with an open-tab count badge that opens a lightweight open-documents switcher sheet/panel supporting unsaved indicators, switching, closing individual tabs, and creating a new note.
- **Per-tab auto-save and non-blocking switching**: Switching tabs no longer triggers the unsaved confirmation dialog. When auto-save is enabled, switching away from a dirty disk-backed writable tab triggers a background silent flush without blocking the switch; when auto-save is disabled or the tab is untitled, its in-memory draft and unsaved dot remain intact. Auto-save debouncing and serialized single-flight write queues are isolated per tab ID, while toggling auto-save on or window blur/backgrounding flushes all eligible dirty tabs.
- **Multi-tab unsaved changes guard**: Prompt or silently flush only on closing a dirty tab, renaming a dirty tab, switching workspaces, closing the desktop window, or restarting to install an update. Extend `UnsavedDialog` to handle both single-document and multi-document confirmation (save/discard/cancel).
- **File lifecycle synchronization**: Renaming an open file or its parent directory updates affected tab paths and names in place without closing them. Deleting a file or parent directory cancels pending auto-saves and closes affected tabs. Opening external standalone files or receiving system file-association events activates an existing tab or adds a coexisting tab.
- **Workspace-scoped tab session persistence**: Persist open disk-backed file paths and the active file path per workspace (and for the no-workspace standalone context) in `preferencesStore` (excluding untitled drafts, capped to recent workspace sessions). On restart or workspace reopen, filter missing paths via `filterExistingPaths`, restore tabs lazily (load the active tab immediately and read remaining tabs on first activation), and fall back to the existing default behavior when no valid paths remain.

## Capabilities

### New Capabilities
- `document-tabs`: Multi-tab document session management, desktop tray-integrated tab bar and interactions, desktop tab keyboard shortcuts, mobile open-documents switcher, and workspace-scoped tab session persistence and restoration.

### Modified Capabilities
- `workspace-file-management`: Refine file/directory lifecycle operations (create, rename, delete) to synchronize with open tabs, and adapt the unsaved changes guard from single-document switches to tab close, workspace switch, window close, and update-install boundaries (no confirmation dialog on switching tabs).
- `markdown-editor`: Preserve editor mode (`wysiwyg` / `source`) and scroll positions independently per tab across tab switches, and isolate auto-save debounce timers, serialized write queues, error deduplication, and top-bar save status per tab.

## Impact

- **Frontend state & types**: `src/types/document.ts`, `src/types/preferences.ts`, `src/stores/documentStore.ts`, `src/stores/preferencesStore.ts`
- **Frontend hooks & workflows**: `src/hooks/useAutoSave.ts`, `src/hooks/useDirtyGuard.ts`, `src/hooks/useKeyboardShortcuts.ts`, `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`, `src/pages/editor-workspace/index.tsx`
- **Frontend UI & styling**: new desktop `src/components/DocumentTabBar/`, new mobile `src/components/MobileTabSwitcher/`, updates to `src/components/TopBar/index.tsx`, `src/components/UnsavedDialog/index.tsx`, `src/components/MarkdownEditorPane/index.tsx`, `src/components/SourceEditor/index.tsx`, `src/styles/theme.css`, `src/i18n/messages.ts`
- **Tests & design docs**: Vitest unit tests under `src/stores/__tests__/` and `src/hooks/__tests__/`, plus design documentation sync in `DESIGN.md` during implementation.
- **Backend / APIs / Dependencies**: No Rust/Tauri backend command changes or new npm dependencies required; reuses existing `readDocument`, `saveDocument`, `saveDocumentAs`, `filterExistingPaths`, and installed Radix UI primitives (`ContextMenu`, `DropdownMenu`, `Sheet`, `Tooltip`).
