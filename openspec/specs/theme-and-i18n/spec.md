# theme-and-i18n Specification

## Purpose

Defines persistent theme selection and bilingual localization synchronized between Nibdown's application shell and the embedded Markdown editor component.

## Requirements

### Requirement: Persistent theme switching across shell and editor
The system SHALL allow users to switch between `light`, `dark`, and `system` theme modes, persist the choice locally, and synchronize the resolved theme across both the application shell and the editor using the isomorphic Glazed Ceramic Studio tray-and-sheet color system.

#### Scenario: Light theme renders daylight ceramic palette
- **WHEN** the resolved theme is `light`
- **THEN** the application shell uses a soft mist-blue-grey outer tray (`#EEF2F7`), a lifted porcelain-white writing sheet (`#FCFDFE`), deep ink typography (`#111827`), and clear cobalt (`#2563EB`) strictly for primary actions, active document capsules, unsaved indicators, and focus rings

#### Scenario: Dark theme preserves isomorphic tray-and-sheet hierarchy
- **WHEN** the resolved theme is `dark`
- **THEN** the application shell keeps the same tray-and-sheet depth relationship using a deep slate tray (`#0D1117`), a lifted glazed slate sheet (`#151B25`), frost-white typography (`#F1F5F9`), and ice cobalt (`#60A5FA`) as the single primary accent, without reverting to pure-black harsh borders or legacy warm-paper/pine-green tones

#### Scenario: Select theme mode explicitly from menu
- **WHEN** a desktop user opens the top-bar theme menu or opens `Settings -> General`, or a mobile user opens `Settings -> General`
- **THEN** the system displays `light`, `dark`, and `system` options with the currently persisted choice clearly marked as selected, and removes duplicated theme controls from the mobile overflow menu and mobile drawer footer

#### Scenario: Switch theme mode at runtime
- **WHEN** the user changes the theme setting from `light` to `dark` while editing a document
- **THEN** the system updates both the application shell and the editor theme immediately without resetting document content, cursor position, or undo history, and persists the preference

#### Scenario: Follow OS color scheme in system mode
- **WHEN** the theme setting is `system` and the operating system appearance switches between light and dark
- **THEN** the system updates the active shell and editor theme automatically to match the OS preference

#### Scenario: Android system bars match resolved theme polarity
- **WHEN** Nibdown runs on Android and the resolved theme initializes, switches explicitly, or follows an OS appearance change
- **THEN** the system sets dark status-bar and navigation-bar icons when the resolved theme is `light` and light icons when the resolved theme is `dark`, while non-Android or non-Tauri runtimes ignore the native call without emitting unhandled errors

### Requirement: Persistent bilingual localization
The system SHALL support `zh-CN` and `en-US` interface languages, persist the selection across sessions, and synchronize all shell copy and built-in editor UI text.

#### Scenario: Select language explicitly from menu
- **WHEN** a desktop or mobile user opens `Settings -> General`
- **THEN** the system displays `zh-CN` and `en-US` options with the active language clearly marked as selected, without duplicating language selectors in the desktop top bar, mobile overflow menu, or mobile drawer footer

#### Scenario: Switch language at runtime
- **WHEN** the user switches the interface language between `zh-CN` and `en-US`
- **THEN** the system updates all shell labels, menus, tooltips, dialogs, and editor built-in menus and search bar strings immediately while preserving the active editing session

#### Scenario: Restore saved preferences on restart
- **WHEN** the user relaunches the application
- **THEN** the system restores the previously saved theme and language preferences before rendering the main editor workspace
