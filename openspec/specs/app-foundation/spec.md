# app-foundation Specification

## Purpose

Defines the cross-platform application foundation, least-privilege security boundaries, and responsive desktop/mobile shell behavior for Nibdown across Windows, macOS, iOS, and Android.

## Requirements

### Requirement: Cross-platform application packaging and initialization
The system SHALL initialize and run as a unified cross-platform application targeting Windows, macOS, Linux, iOS, and Android with shared frontend code and a native backend host.

#### Scenario: Application launches with a ready editing shell
- **WHEN** the user launches Nibdown on a supported desktop or mobile platform
- **THEN** the system renders the main application shell and initializes the local storage runtime without requiring network connectivity

#### Scenario: Application enforces least-privilege host capabilities
- **WHEN** the frontend runtime invokes host capabilities
- **THEN** the system permits only explicitly declared filesystem, dialog, and application protocol permissions and denies undeclared host privileges

#### Scenario: Linux desktop bundle builds with desktop metadata and icons
- **WHEN** the application is packaged for Linux (such as a `.deb` bundle on Ubuntu)
- **THEN** the build produces a valid desktop package containing application category metadata, short and long descriptions, and multi-resolution desktop launcher icons

#### Scenario: Unsupported native window theme API fails gracefully on Linux
- **WHEN** the user changes theme preference on a Linux desktop environment whose window manager does not support programmatic window theme updates
- **THEN** the shell and editor still update their theme immediately without emitting an unhandled asynchronous error

#### Scenario: CI validates Linux desktop builds alongside Windows and macOS
- **WHEN** continuous integration runs desktop build checks on repository changes
- **THEN** the desktop build matrix compiles the Tauri application on Linux (`ubuntu-22.04`) in addition to Windows and macOS

### Requirement: Desktop and mobile adaptive layout
The system SHALL adapt its workspace navigation, toolbar layout, and viewport spacing to desktop and mobile form factors.

#### Scenario: Desktop layout provides collapsible workspace sidebar
- **WHEN** the viewport runs in desktop layout mode
- **THEN** the system displays a top action bar, a collapsible workspace sidebar, and the primary editor area side by side

#### Scenario: Desktop top bar displays shortcut tooltips
- **WHEN** a desktop user hovers over or focuses a top action bar icon button with a bound shortcut or action label
- **THEN** the system displays a tooltip containing the action label and, where applicable, the platform-appropriate keyboard shortcut hint

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the system hides the persistent sidebar into a toggleable slide-in drawer and applies system safe-area insets so controls remain unobstructed by notches or navigation bars

#### Scenario: Mobile top bar groups secondary actions into an overflow menu
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the top action bar keeps navigation, note creation, mode switching, and saving directly accessible while grouping secondary actions (import, export, theme selection, and language selection) into an overflow menu

### Requirement: Mobile virtual keyboard avoidance
The system SHALL adjust the active editor viewport when an on-screen virtual keyboard opens or resizes on mobile devices.

#### Scenario: Soft keyboard opens while editing on mobile
- **WHEN** the mobile user focuses the editor and the virtual keyboard opens
- **THEN** the system resizes or scrolls the editable container and offsets active toast notifications so the active cursor position, editor controls, and notifications remain visible above the keyboard and safe-area insets

### Requirement: Accessible overlay behavior and notification queue
The system SHALL provide accessible modal dialogs, drawers, menus, and queued toast notifications across desktop and mobile shell controls.

#### Scenario: Modal dialog traps focus and dismisses with Escape when idle
- **WHEN** a modal dialog or slide-in drawer is open and no blocking async action is in progress
- **THEN** keyboard focus stays trapped inside the active overlay, pressing `Escape` closes it with a smooth transition, and focus returns to the invoking control

#### Scenario: Multiple notifications display as a non-overlapping queue
- **WHEN** multiple informational or error notices are triggered in rapid succession
- **THEN** the system displays them in a managed notification queue without prematurely dropping unread error notices

### Requirement: WebView stylesheet compatibility and editor style isolation
The system SHALL keep shell styling compatible with the application's minimum supported platform WebViews and isolated from the embedded Markdown editor's styles.

#### Scenario: Shell styles render on minimum supported WebViews
- **WHEN** Nibdown runs on macOS 11+, Linux WebKitGTK 4.1+, iOS 14+, or Android API 24+ WebViews
- **THEN** shell layout, colors, and interactive states render consistently without relying on unsupported cascade-layer syntax or wide-gamut color functions, and Linux desktops provide legible sans-serif and CJK font fallbacks

#### Scenario: Shell styling coexists cleanly with embedded editor styles
- **WHEN** the user opens a Markdown document in rich-text editing mode
- **THEN** shell base styles and utility rules do not distort editor typography, toolbars, or popovers
