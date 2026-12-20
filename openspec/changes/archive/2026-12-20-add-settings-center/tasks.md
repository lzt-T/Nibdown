# Tasks

## 1. Preferences Schema & Store

- [x] 1.1 Extend `src/types/preferences.ts` with `EditorFontSize`, `EditorPageWidth`, `AutoSaveDelayMs`, `SettingsCategory`, default constants, `EDITOR_PAGE_WIDTH_MAP`, and `resolveSourceFontSize()`, and verify `tsc --noEmit` passes.
- [x] 1.2 Extend `PersistedPreferences` and actions in `src/stores/preferencesStore.ts` with `editorFontSize` (`16`), `editorPageWidth` (`'standard'`), `defaultEditorMode` (`'wysiwyg'`), `sourceLineWrap` (`true`), `sourceShowLineNumbers` (`false`), `autoSaveDelayMs` (`1000`), `restoreLastSession` (`true`), typed setters, `clearRecentHistory()`, and strict allow-list sanitization in `loadPersistedPreferences()`.
- [x] 1.3 Add unit tests in `src/stores/__tests__/stores.test.ts` covering default initialization, legacy/invalid payload fallbacks, persistence of new setters, and `clearRecentHistory()`, and verify `vitest run src/stores/__tests__/stores.test.ts` passes.

## 2. Live Editor, Auto-Save & Session Integration

- [x] 2.1 Add `--nb-editor-font-size` and `--nb-editor-max-width` live binding to `src/styles/editor-overrides.css` (scoped to `.nb-editor-canvas .zt-md-editor:not(#\#):not(#\#):not(#\#) .ProseMirror`) and `src/components/MarkdownEditorPane/index.tsx` (keeping mobile full-width) without changing `slotEditorKey`, and verify default `16px` / `820px` matches existing layout.
- [x] 2.2 Update `src/components/SourceEditor/index.tsx` and `src/components/SourceEditor/theme.ts` to bind `--nb-source-font-size` and `--nb-editor-max-width`, add `Compartment` refs for `lineWrap` (`EditorView.lineWrapping`) and `showLineNumbers` (`lineNumbers()`), switch horizontal overflow to `'auto'` when wrap is off, and style glazed gutters with `hex`/`rgba` tokens.
- [x] 2.3 Update `src/stores/documentStore.ts` (`openDocument`, `openUntitled`, `restoreLazyTabs`) to accept optional `initialMode`, wire `defaultEditorMode` and the `restoreLastSession` gate into `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`, and update `src/hooks/useAutoSave.ts` to subscribe to `autoSaveDelayMs` as the default debounce delay.
- [x] 2.4 Update/add unit tests in `src/stores/__tests__/stores.test.ts` and `src/hooks/__tests__/useAutoSave.test.ts` covering `initialMode` for new vs. existing tabs and configurable `autoSaveDelayMs`, and verify those test files pass via `vitest run`.

## 3. Switch Primitive, I18n & Settings Center UI

- [x] 3.1 Create `src/components/ui/switch.tsx` wrapping `radix-ui` `Switch` with `React.forwardRef` and Glazed Ceramic `hex`/`rgba` tokens, matching existing UI primitive conventions.
- [x] 3.2 Add complete synchronized `zh-CN` and `en-US` copy for the Settings Center (categories, labels, option names, helper copy, shortcuts table, and empty/cleared states) to `src/i18n/messages.ts`, verifying type parity between both locales via `tsc --noEmit`.
- [x] 3.3 Implement `src/components/SettingsDialog/` (`index.tsx`, `SettingsRow.tsx`, `sections/GeneralSection.tsx`, `sections/EditorSection.tsx`, `sections/FilesSection.tsx`, `sections/AboutSection.tsx`) with desktop two-pane `Dialog` (~700px), mobile bottom `Sheet` respecting safe areas and viewport height, platform-aware hiding (page width, clear recent history, shortcuts sheet hidden on mobile), unread update dot on `About & Updates`, and clean `UpdateDialog` handoff.
- [x] 3.4 Add unit/render coverage for `SettingsDialog` platform visibility and `clearRecentHistory` / update handoff behavior (following existing Vitest + jsdom testing conventions) and verify it passes.

## 4. Streamlined Entry Points, Shortcuts & Design Docs

- [x] 4.1 Extend `src/hooks/useKeyboardShortcuts.ts` with optional `onOpenSettings` bound to `Ctrl/Cmd + ,` (working with or without open tabs) and verify no collision with existing shortcuts.
- [x] 4.2 Update `src/components/TopBar/index.tsx` so desktop right side shows `[Theme] [SaveControl] [Settings gear with unread dot and Mod+, tooltip]` and mobile overflow menu keeps only `Import Note`, `Export Note`, and `Settings` (with unread dot); remove the orphaned `src/components/TopBar/UpdateMenuItems.tsx`.
- [x] 4.3 Update `src/components/MobileDrawer/index.tsx` to replace the duplicated Theme + Language footer block with a single `Settings` row (with unread dot) that closes the drawer before opening Settings on the next tick, and update `src/components/__tests__/mobileDrawerIsolation.test.tsx` to match the updated props.
- [x] 4.4 Wire `SettingsDialog`, `onOpenSettings`, `clearRecentHistory`, editor typography/width CSS custom properties, source view props, and `UpdateDialog` handoff in `src/pages/editor-workspace/index.tsx`.
- [x] 4.5 Update `DESIGN.md` Layout and Components sections to document the Settings Center, streamlined desktop TopBar, and simplified mobile overflow menu / drawer footer.

## 5. Integration Verification

- [ ] 5.1 Run `pnpm typecheck` and `pnpm test` (or `npx tsc --noEmit` / `npx vitest run` per user confirmation) and verify all type checks and unit tests pass with zero regressions.
- [ ] 5.2 Manually verify desktop and mobile layouts in both `zh-CN`/`en-US` and `light`/`dark` themes: `Ctrl/Cmd+,` and gear entry, `Esc` close, live font size/width/line wrap/line numbers changes without losing undo history or cursor position, auto-save delay sync with `SaveControl`, `restoreLastSession` toggle, `clearRecentHistory`, unread update dot placement, and `UpdateDialog` handoff without stacked focus traps.

## Workflow follow-up

- Archive the `add-settings-center` change after implementation and review are complete, syncing delta specs to `openspec/specs/`.
