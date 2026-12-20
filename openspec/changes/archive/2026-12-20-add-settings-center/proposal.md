# Proposal

## Why

Nibdown's preferences are currently scattered and duplicated across the desktop top bar (`Theme`, `Language`, `SaveControl`, and a sparse `...` menu holding only update items), a long 12-item mobile overflow menu, and a duplicated theme/language block in the mobile drawer footer. At the same time, there is no dedicated home for core writing preferences such as font size, reading page width, default editor mode, source view options, auto-save delay, tab session restoration, recent history cleanup, or a keyboard shortcuts reference.

## What Changes

- Introduce a dedicated, bilingual (`zh-CN` / `en-US`) **Settings Center** accessible from a desktop top-bar gear button and `Ctrl/Cmd + ,` shortcut, as well as the mobile overflow menu and mobile drawer footer.
- Render the Settings Center as a centered two-pane modal dialog (~700px wide, left 4-category navigation + right content area) on desktop and a bottom/full-height `Sheet` with compact category switching on mobile, closing cleanly via `Esc` or the close button without disrupting the editing session.
- Organize preferences into four lean categories:
  1. **General (通用)**: Appearance theme (`light` / `dark` / `system`) and interface language (`zh-CN` / `en-US`).
  2. **Editor (编辑器)**: Body font size (`14` / `15` / `16` default / `18` / `20` px, with source view tracking `max(12, fontSize - 2)` so default `16px` preserves the current `14px` source size), reading page width (`compact`: `720px` / `standard`: `820px` default / `wide`: `960px` / `full`, hidden on mobile), default editor mode for newly opened or created documents (`wysiwyg` default / `source`), and source view toggles (`lineWrap` default on, `lineNumbers` default off).
  3. **Files & Storage (文件与保存)**: Auto-save toggle (default on), auto-save delay (`500` / `1000` default / `3000` ms, inactive when auto-save is disabled), restore open tabs on startup / workspace switch (default on), and clear recent workspaces & files action (desktop-only).
  4. **About & Updates (关于与更新)**: Current version display (`Nibdown vX.Y.Z`), manual "Check for Updates" action, automatic startup update check toggle, and read-only keyboard shortcuts cheat sheet (desktop-only).
- Streamline shell entry points (Choice B):
  - **Desktop TopBar**: Replace the language dropdown and `MoreHorizontal` overflow menu with a single Settings gear button (carrying the unread update indicator dot). Keep the quick Theme dropdown and `SaveControl` (which retains its quick `Auto-save` toggle synchronized with Settings).
  - **Mobile TopBar overflow menu**: Slim down to document actions (`Import Note`, `Export Note`) plus `Settings` (with unread update dot).
  - **MobileDrawer footer**: Replace the duplicated Theme and Language segmented controls with a single `Settings` row (with unread update dot).
- **Out of Scope**: Custom `./assets/` image directory, font family/serif switching, custom keybinding remapping, and cloud sync.

## Capabilities

### New Capabilities
- `app-settings`: Dedicated responsive Settings Center with four-category navigation, platform-aware visibility, desktop `Ctrl/Cmd + ,` shortcut, backward-compatible local preference persistence, live application of changes, and streamlined top-bar/drawer entry points.

### Modified Capabilities
- `theme-and-i18n`: Desktop keeps the quick top-bar theme menu while also exposing theme in Settings -> General; mobile moves theme selection into Settings -> General (removing overflow menu and drawer footer duplicates). Language selection moves solely into Settings -> General on both desktop and mobile.
- `markdown-editor`: Adds configurable editor typography (font size), desktop reading page width, default view mode for newly opened/created documents, and live source editor toggles (line wrap, line numbers). Extends configurable automatic saving with selectable debounce delay (`500ms` / `1000ms` default / `3000ms`) and updates auto-save control placement for mobile/settings parity.
- `document-tabs`: Makes workspace-scoped tab session restoration controllable via the `restoreLastSession` preference in Settings (default enabled).
- `app-updater`: Moves "Check for Updates", current version display, and the automatic startup check toggle out of the top-bar overflow menu into Settings -> About & Updates, and surfaces the unread update indicator dot on the Settings entry and About & Updates tab.

## Impact

- **Frontend state & types**: `src/types/preferences.ts`, `src/stores/preferencesStore.ts`, `src/stores/documentStore.ts`.
- **Hooks**: `src/hooks/useAutoSave.ts`, `src/hooks/useKeyboardShortcuts.ts`, `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`.
- **UI components & styles**: New `src/components/ui/switch.tsx`, new `src/components/SettingsDialog/` (shell + 4 section components), `src/components/TopBar/index.tsx` (and retiring `UpdateMenuItems.tsx` once superseded), `src/components/MobileDrawer/index.tsx`, `src/components/MarkdownEditorPane/index.tsx`, `src/components/SourceEditor/index.tsx`, `src/components/SourceEditor/theme.ts`, `src/styles/editor-overrides.css`, `src/pages/editor-workspace/index.tsx`.
- **Localization & docs**: `src/i18n/messages.ts`, `DESIGN.md`, and corresponding unit tests.
- **Dependencies & backend**: Zero new npm or Cargo dependencies (reuses `radix-ui` Dialog/Switch and `@codemirror/view` `lineNumbers`). No Rust/Tauri capability, CSP, or `./assets/` image path changes.
