# app-foundation Specification

## Purpose

Defines the cross-platform application foundation, least-privilege security boundaries, and responsive desktop/mobile shell behavior for Nibdown across Windows, macOS, iOS, and Android.

## Requirements

### Requirement: Four-platform application packaging and initialization
The system SHALL initialize and run as a unified cross-platform application targeting Windows, macOS, iOS, and Android with shared frontend code and a native backend host.

#### Scenario: Application launches with a ready editing shell
- **WHEN** the user launches Nibdown on a supported desktop or mobile platform
- **THEN** the system renders the main application shell and initializes the local storage runtime without requiring network connectivity

#### Scenario: Application enforces least-privilege host capabilities
- **WHEN** the frontend runtime invokes host capabilities
- **THEN** the system permits only explicitly declared filesystem, dialog, and application protocol permissions and denies undeclared host privileges

### Requirement: Desktop and mobile adaptive layout
The system SHALL adapt its workspace navigation, toolbar layout, and viewport spacing to desktop and mobile form factors.

#### Scenario: Desktop layout provides collapsible workspace sidebar
- **WHEN** the viewport runs in desktop layout mode
- **THEN** the system displays a top action bar, a collapsible workspace sidebar, and the primary editor area side by side

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the system hides the persistent sidebar into a toggleable drawer and applies system safe-area insets so controls remain unobstructed by notches or navigation bars

### Requirement: Mobile virtual keyboard avoidance
The system SHALL adjust the active editor viewport when an on-screen virtual keyboard opens or resizes on mobile devices.

#### Scenario: Soft keyboard opens while editing on mobile
- **WHEN** the mobile user focuses the editor and the virtual keyboard opens
- **THEN** the system resizes or scrolls the editable container so the active cursor position and editor controls remain visible above the keyboard
