# app-settings Specification

## Purpose

Provides a unified, responsive, and bilingual Settings Center that consolidates application preferences, editing defaults, file/session controls, and update/about information across desktop and mobile without cluttering the writing chrome.

## Requirements

### Requirement: Cross-platform Settings Center entry and responsive layout
The system SHALL provide a dedicated Settings Center reachable from the desktop top bar, a desktop keyboard shortcut, the mobile overflow menu, and the mobile navigation drawer footer, adapting its container to desktop and mobile viewports.

#### Scenario: Open Settings Center on desktop via gear button or shortcut
- **WHEN** a desktop user clicks the top-bar Settings gear button or presses `Ctrl+,` (or `Cmd+,` on macOS)
- **THEN** the system opens a centered two-pane Settings modal with left category navigation and a right content panel without disturbing the active document or losing editing state

#### Scenario: Close Settings Center cleanly with Escape or close button
- **WHEN** the user presses `Escape` or clicks the Settings close control
- **THEN** the Settings Center closes and preserves all changes already applied along with the active document, cursor context, and unsaved state

#### Scenario: Open Settings Center on mobile without modal lock conflicts
- **WHEN** a mobile user selects `Settings` from the top-bar overflow menu or taps the `Settings` row in the navigation drawer footer
- **THEN** the system dismisses the menu or drawer first and opens the Settings Center as a bottom sheet with compact category switching and safe-area padding

#### Scenario: Display unread update indicator on Settings entries
- **WHEN** an unskipped newer stable update is discovered
- **THEN** the system displays an unread indicator dot on the desktop top-bar Settings gear button, the mobile overflow trigger and its Settings item, the mobile drawer Settings row, and the `About & Updates` category tab inside Settings

### Requirement: Four-category preference architecture and platform-aware visibility
The system SHALL organize Settings into four bilingual (`zh-CN` / `en-US`) categories—`General`, `Editor`, `Files & Storage`, and `About & Updates`—and hide desktop-only controls on mobile viewports.

#### Scenario: Display all four categories with synchronized localization
- **WHEN** the user opens the Settings Center in either `zh-CN` or `en-US` and switches between `General`, `Editor`, `Files & Storage`, and `About & Updates`
- **THEN** every category label, setting title, option label, button, and read-only reference renders in the active interface language

#### Scenario: Hide desktop-only controls on mobile
- **WHEN** the user opens the Settings Center on a mobile viewport
- **THEN** the system hides desktop-only controls (reading page width, clear recent history, and the keyboard shortcuts reference) while keeping all applicable theme, language, font size, default mode, source view, auto-save, session restoration, and update controls accessible

#### Scenario: Show read-only keyboard shortcuts reference on desktop
- **WHEN** a desktop user opens the `About & Updates` category
- **THEN** the system displays a compact read-only cheat sheet of active host shortcuts (including Save, Open File, Close Tab, Switch Tabs, Toggle Outline, and Open Settings) matching the platform modifier key

### Requirement: Backward-compatible local preference persistence and live updates
The system SHALL persist all Settings preferences locally with safe defaults for legacy stored data, apply changes immediately without rebuilding active editors, and support clearing recent workspace and file history.

#### Scenario: Restore defaults safely for legacy or invalid persisted values
- **WHEN** the application starts with persisted preferences missing newly added fields or containing out-of-range values
- **THEN** the system falls back safely to defaults (`editorFontSize: 16`, `editorPageWidth: 'standard'`, `defaultEditorMode: 'wysiwyg'`, `sourceLineWrap: true`, `sourceShowLineNumbers: false`, `autoSaveDelayMs: 1000`, `restoreLastSession: true`) without crashing or wiping existing valid settings

#### Scenario: Changes take effect immediately without losing editing state
- **WHEN** the user modifies theme, language, font size, reading page width, source editor options, or auto-save settings inside the Settings Center
- **THEN** the system persists the new value locally and applies it live to the shell and open editors without resetting document text, dirty state, cursor position, or undo history

#### Scenario: Clear recent workspaces and files on desktop
- **WHEN** a desktop user activates the Clear Recent History control inside `Files & Storage`
- **THEN** the system immediately empties both recent workspaces and recent files, persists the empty lists locally, and disables or updates the control to reflect that history is empty
