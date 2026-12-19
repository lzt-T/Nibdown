# theme-and-i18n Specification

## Purpose

Defines persistent theme selection and bilingual localization synchronized between Nibdown's application shell and the embedded Markdown editor component.

## Requirements

### Requirement: Persistent theme switching across shell and editor
The system SHALL allow users to switch between `light`, `dark`, and `system` theme modes, persist the choice locally, and synchronize the resolved theme across both the application shell and the editor.

#### Scenario: Select theme mode explicitly from menu
- **WHEN** the user opens the theme menu on desktop or inside the mobile overflow menu
- **THEN** the system displays `light`, `dark`, and `system` options with the currently persisted choice clearly marked as selected

#### Scenario: Switch theme mode at runtime
- **WHEN** the user changes the theme setting from `light` to `dark` while editing a document
- **THEN** the system updates both the application shell and the editor theme immediately without resetting document content, cursor position, or undo history, and persists the preference

#### Scenario: Follow OS color scheme in system mode
- **WHEN** the theme setting is `system` and the operating system appearance switches between light and dark
- **THEN** the system updates the active shell and editor theme automatically to match the OS preference

### Requirement: Persistent bilingual localization
The system SHALL support `zh-CN` and `en-US` interface languages, persist the selection across sessions, and synchronize all shell copy and built-in editor UI text.

#### Scenario: Select language explicitly from menu
- **WHEN** the user opens the language menu on desktop or inside the mobile overflow menu
- **THEN** the system displays `zh-CN` and `en-US` options with the active language clearly marked as selected

#### Scenario: Switch language at runtime
- **WHEN** the user switches the interface language between `zh-CN` and `en-US`
- **THEN** the system updates all shell labels, menus, tooltips, dialogs, and editor built-in menus and search bar strings immediately while preserving the active editing session

#### Scenario: Restore saved preferences on restart
- **WHEN** the user relaunches the application
- **THEN** the system restores the previously saved theme and language preferences before rendering the main editor workspace
