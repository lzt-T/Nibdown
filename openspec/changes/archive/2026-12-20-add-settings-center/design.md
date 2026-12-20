# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope. Nibdown stores user preferences in `localStorage` under `nibdown.preferences.v1` via `usePreferencesStore`, renders the WYSIWYG editor through `zt-react-milkdown` (`0.1.45`) with unlayered CSS overrides in `src/styles/editor-overrides.css`, and lazily mounts CodeMirror 6 in `src/components/SourceEditor/` using `Compartment` reconfiguration for theme, highlight, read-only state, and placeholder.

All shell styling uses `hex`/`rgba` tokens in `src/styles/theme.css` for low-version WebView compatibility (macOS 11+, WebKitGTK 4.1+, iOS 14+, Android API 24+), and `radix-ui` (`Dialog`, `Sheet`, `DropdownMenu`, `Switch`) is already bundled. Note that `zt-react-milkdown`'s compiled stylesheet uses `:not(#\#)` specificity layers (3 layers on `.zt-md` / `.zt-md-body` / `.zt-md-editor`) and sizes headings, inline code, and math with `em` units relative to `.ProseMirror`.

## Goals / Non-Goals

**Goals:**
- Provide one scalable, responsive Settings Center (`Dialog` on desktop, `Sheet` on mobile) with four cohesive categories (`general`, `editor`, `files`, `about`).
- Apply typography, width, source display, theme, language, and auto-save changes live without remounting `MilkdownEditor` or resetting CodeMirror undo history, cursor position, or dirty state.
- Preserve strict backward compatibility for existing `nibdown.preferences.v1` payloads and default behavior (default `16px` body font, `14px` source font, `820px` reading width, `wysiwyg` default mode, line wrap on, line numbers off, auto-save on at `1000ms`, session restore on).
- Introduce zero new npm or Cargo dependencies and zero backend/permission changes.

**Non-Goals:**
- Customizing the `./assets/` image directory, font family selection, user-editable keybindings, or cross-device sync.
- Refactoring unrelated parts of `EditorWorkspacePage`, `MarkdownEditorPane`, or `SourceEditor`.
- Changing desktop `SaveControl`'s split-button vs. status-dropdown rhythm.

## Decisions

### 1. Data Model & Backward-Compatible Persistence

Extend `src/types/preferences.ts` and `PersistedPreferences` in `src/stores/preferencesStore.ts`:

```ts
export type EditorFontSize = 14 | 15 | 16 | 18 | 20;
export type EditorPageWidth = 'compact' | 'standard' | 'wide' | 'full';
export type AutoSaveDelayMs = 500 | 1000 | 3000;
export type SettingsCategory = 'general' | 'editor' | 'files' | 'about';

// New fields added to PersistedPreferences (all under nibdown.preferences.v1)
editorFontSize: EditorFontSize;          // default: 16
editorPageWidth: EditorPageWidth;        // default: 'standard' (820px)
defaultEditorMode: EditorMode;           // default: 'wysiwyg'
sourceLineWrap: boolean;                 // default: true
sourceShowLineNumbers: boolean;          // default: false
autoSaveDelayMs: AutoSaveDelayMs;        // default: 1000
restoreLastSession: boolean;             // default: true
```

- **Typed setters + `clearRecentHistory()`**: Add one setter per preference field (persisting via `toPersistedSnapshot`) and `clearRecentHistory()`, which sets `recentWorkspaces: []` and `recentFiles: []` and persists immediately.
- **Load-time sanitization**: Use explicit allow-lists (`VALID_FONT_SIZES`, `VALID_PAGE_WIDTHS`, `VALID_AUTO_SAVE_DELAYS`, `wysiwyg | source`, boolean checks) inside `loadPersistedPreferences()` so legacy payloads missing new fields or containing corrupt values fall back individually without discarding other valid preferences.
- **Rationale**: Extending `nibdown.preferences.v1` avoids a storage key migration and keeps legacy installations working seamlessly.

### 2. Typography & Reading Page Width Hot-Application

Define shared pure lookup tables (e.g., in `src/types/preferences.ts` or a small constants helper):
- `EDITOR_PAGE_WIDTH_MAP: Record<EditorPageWidth, string>`:
  - `compact`: `'720px'`
  - `standard`: `'820px'`
  - `wide`: `'960px'`
  - `full`: `'100%'`
- Source font size derivation: `resolveSourceFontSize(fontSize: EditorFontSize): number => Math.max(12, fontSize - 2)` (default `16px` yields `14px`, matching the existing hardcoded value).

Apply CSS custom properties (`--nb-editor-font-size` and `--nb-editor-max-width`) on the editor canvas wrapper in `EditorWorkspacePage` (or `MarkdownEditorPane` container) instead of hardcoding `max-w-[820px]` and `fontSize: '14px'`:
- **WYSIWYG**: In `src/styles/editor-overrides.css`, set `font-size: var(--nb-editor-font-size, 16px);` on `.nb-editor-canvas .zt-md-editor:not(#\#):not(#\#):not(#\#) .ProseMirror`. Because `zt-react-milkdown` scales headings, inline code, and KaTeX with `em`, every typographic element scales proportionally without remounting `MilkdownEditor`. Wait—to avoid shrinking or blowing up floating popovers/toolbars, scope strictly to `.ProseMirror` (not `.zt-md`). Replace `max-w-[820px]` on `.nb-editor-canvas` with `max-w-[var(--nb-editor-max-width,820px)]` on desktop (and keep `max-w-full` on mobile).
- **Source view**: Pass `fontSize`, `maxWidth`, `lineWrap`, and `showLineNumbers` props (or read CSS vars for width/font size) to `SourceEditor`. Updating `fontSize` / `maxWidth` via CSS custom properties or `themeCompartment` reconfiguration updates CodeMirror live without tearing down editor state. Using CSS variables `--nb-source-font-size` and `--nb-editor-max-width` in `createSourceTheme` avoids unnecessary theme compartment dispatches when width or font size changes.

- **Alternative considered**: Passing `fontSize` or `pageWidth` into `slotEditorKey` — rejected because remounting destroys undo history, cursor position, and scroll state.

### 3. CodeMirror 6 Live Reconfiguration for Source View Options

In `src/components/SourceEditor/index.tsx`:
- Add two dedicated `Compartment` refs:
  - `lineWrapCompartmentRef`: toggles between `EditorView.lineWrapping` (`lineWrap === true`) and `[]` (`lineWrap === false`).
  - `lineNumbersCompartmentRef`: toggles between `lineNumbers()` from `@codemirror/view` (`showLineNumbers === true`) and `[]` (`showLineNumbers === false`).
- When either prop changes, call `view.dispatch({ effects: compartment.reconfigure(...) })`.
- In `src/components/SourceEditor/theme.ts`, style `.cm-gutters` and `.cm-activeLineGutter` with subtle Glazed Ceramic Studio tokens (`backgroundColor: 'transparent'`, `color: 'var(--nb-text-muted)'`, `borderRight: '1px solid var(--nb-border-subtle)'`, crisp tabular-nums padding) and switch `.cm-scroller` `overflowX` to `'auto'` when line wrapping is disabled so long lines remain horizontally scrollable.

### 4. Default Mode, Auto-Save Delay & Session Restoration

- **Default editor mode (`src/stores/documentStore.ts`)**: Extend `openDocument`, `openUntitled`, and `restoreLazyTabs` with an optional `initialMode?: EditorMode` parameter (defaulting to `'wysiwyg'`). Callers in `useWorkspaceActions` pass `usePreferencesStore.getState().defaultEditorMode`. Already-open tabs are untouched, and `restoreLazyTabs` assigns the default mode to restored tabs when creating them. Keeping `documentStore` free of a direct `preferencesStore` import preserves clean unidirectional store boundaries and keeps existing store tests predictable.
- **Auto-save delay (`src/hooks/useAutoSave.ts`)**: Subscribe to `autoSaveDelayMs` from `usePreferencesStore`. Resolve `const delay = optionsRef.current.debounceMs ?? autoSaveDelayMs;` inside the scheduling effect and include `autoSaveDelayMs` in the effect dependency array so changing the delay while auto-save is active re-evaluates pending timers cleanly. Existing unit tests injecting `options.debounceMs` remain unaffected.
- **Session restoration toggle (`src/pages/editor-workspace/hooks/useWorkspaceActions.ts`)**: At the top of `restoreSessionForWorkspace`, check `usePreferencesStore.getState().restoreLastSession`. When `false`, skip reading `getTabSession(wsRoot)` and jump straight to the `fallbackDocPath` / `clearDocument()` branch.

### 5. Responsive UI Architecture & Component Breakdown

- **`src/components/ui/switch.tsx`**: Thin `React.forwardRef` wrapper around `Switch` from `radix-ui`, styled with Glazed Ceramic tokens (`bg-segmented-track` / `bg-input` when unchecked, `bg-primary` cobalt when checked, crisp white/elevated thumb, `focus-visible:ring-2`).
- **`src/components/SettingsDialog/`** (split by responsibility so every file stays well under 500 lines):
  - `index.tsx`: Controlled shell accepting `open`, `onOpenChange`, `initialCategory?`, `isMobile`, update props/handlers, and `onClearRecent` / shortcut display. On desktop, renders a `DialogContent` (~`w-[min(calc(100%-2rem),700px)] h-[min(calc(100dvh-4rem),540px)] p-0 overflow-hidden`) split into a fixed `180px` left navigation rail (`bg-tray/60` with 4 category buttons + unread dot on `About & Updates`) and a scrollable right content column (`bg-popover`). On mobile, renders a `Sheet` (`side="bottom"`, max height respecting `--nb-viewport-height` and `--nb-safe-area-*`, `14px` top radius) with a compact horizontal 4-category switcher and scrollable section body.
  - `SettingsRow.tsx`: Minimal shared row layout helper (title + optional concise helper text on the left, control on the right) to avoid repeating spacing/border markup across sections.
  - `sections/GeneralSection.tsx`: Theme (`light` / `dark` / `system` segmented control) and Language (`zh-CN` / `en-US` segmented control).
  - `sections/EditorSection.tsx`: Font size (`14` / `15` / `16` / `18` / `20` px segmented or compact selector), reading page width (`compact` / `standard` / `wide` / `full`, hidden when `isMobile`), default mode (`wysiwyg` / `source`), and source view `Switch` toggles (`lineWrap`, `lineNumbers`).
  - `sections/FilesSection.tsx`: Auto-save `Switch`, auto-save delay (`0.5s` / `1s` / `3s`, disabled when `!autoSave`), restore open tabs `Switch`, and Clear Recent History button (hidden when `isMobile`, disabled when both recent lists are empty).
  - `sections/AboutSection.tsx`: Version label (`Nibdown vX.Y.Z`), manual Check for Updates button (showing unread dot when `hasUnreadUpdate`), automatic startup check `Switch`, and desktop-only read-only keyboard shortcuts cheat sheet (using declarative shortcut array with platform `⌘` / `Ctrl+` prefix).
- **Streamlined entry points (Choice B)**:
  - `src/components/TopBar/index.tsx`:
    - Desktop right side: `[Theme dropdown] [SaveControl] [Settings gear button]`. Remove the Language dropdown and `MoreHorizontal` overflow menu. Place the `hasUnreadUpdate` dot on the gear button and show `Mod+,` in its tooltip.
    - Mobile top bar `...` overflow menu: Keep only `Import Note`, `Export Note`, separator, and `Settings` (with unread dot). Remove auto-save checkbox, theme radio group, language radio group, and `UpdateMenuItems`.
  - `src/components/MobileDrawer/index.tsx`: Replace the duplicated Theme + Language footer block with a single clean `Settings` button row (gear icon, label, optional version text, unread update dot). Tapping it closes the drawer first and triggers opening Settings on the next tick. Remove now-unused theme/locale props from `MobileDrawer` (and update `mobileDrawerIsolation.test.tsx`).
  - `src/components/TopBar/UpdateMenuItems.tsx`: Delete once no remaining caller imports it (orphan created by this change).
- **Global shortcut (`src/hooks/useKeyboardShortcuts.ts`)**: Add optional `onOpenSettings?: () => void`, triggered on `mod && !altKey && !shiftKey && event.key === ','`. Works regardless of whether a tab is open.
- **Design documentation (`DESIGN.md`)**: Update the Layout and Components sections to reflect the streamlined TopBar, MobileDrawer footer, and new Settings Center.

### 6. UpdateDialog Handoff

When a user triggers "Check for Updates" inside `Settings -> About & Updates` and a newer version is found (opening `UpdateDialog`), close `SettingsDialog` before or as `UpdateDialog` opens (via the existing `onCheckForUpdate` handler in `EditorWorkspacePage` or closing Settings upon clicking Check for Updates when an update modal is triggered). That avoids stacking two Radix modal dialogs and keeps `Escape` and focus-trap behavior predictable.

## Risks / Trade-offs

- **[Radix modal pointer-events lock when opening Settings from MobileDrawer or Mobile overflow menu]** -> Reuse the existing `window.setTimeout(..., 0)` handoff (`runAfterMenuClose`) so the dropdown/drawer finishes unmounting before `SettingsDialog` opens.
- **[Stacking Settings modal with `UpdateDialog`]** -> Close Settings when `UpdateDialog` opens (or trigger `onCloseSettings()` before handing off to `updateDialogOpen`), ensuring only one modal focus trap is active at a time.
- **[`zt-react-milkdown` CSS specificity leaking or ignoring font size]** -> Match the exact `:not(#\#):not(#\#):not(#\#)` prefix already validated in `src/styles/editor-overrides.css`, scope `font-size` strictly to `.ProseMirror`, and verify headings, inline code, tables, and KaTeX scale cleanly while popovers stay crisp.
- **[Low-version WebView CSS compatibility]** -> Author `Switch`, `SettingsDialog`, and updated `SourceEditor` gutter styles exclusively with `hex` / `rgba` variables from `src/styles/theme.css` (no `oklch`, no unguarded `color-mix`).
- **[`EditorWorkspacePage` file size (currently 883 lines)]** -> Keep `EditorWorkspacePage` changes minimal (state for `settingsOpen`, passing props to `TopBar` / `MobileDrawer` / `SettingsDialog`, and applying editor CSS vars). Do not widen scope to decompose unrelated parts of `EditorWorkspacePage`.
