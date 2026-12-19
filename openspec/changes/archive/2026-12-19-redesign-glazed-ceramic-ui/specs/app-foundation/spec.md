# Spec Delta

## MODIFIED Requirements

### Requirement: Cross-platform application packaging and initialization
The system SHALL initialize and run as a unified cross-platform application targeting Windows, macOS, Linux, iOS, and Android with shared frontend code and a native backend host.

#### Scenario: Application launches with a ready editing shell
- **WHEN** the user launches Nibdown on a supported desktop or mobile platform
- **THEN** the system renders the main application shell and initializes the local storage runtime without requiring network connectivity

#### Scenario: Application enforces least-privilege host capabilities
- **WHEN** the frontend runtime invokes host capabilities
- **THEN** the system permits only explicitly declared filesystem, dialog, and application protocol permissions and denies undeclared host privileges

#### Scenario: Application icon aligns with the Glazed Ceramic Studio palette
- **WHEN** the application icons are generated and bundled for desktop or mobile platforms
- **THEN** the icons preserve the Nibdown fountain-pen-nib silhouette while using the updated Glazed Ceramic Studio cobalt/slate and porcelain-white palette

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
The system SHALL adapt its workspace navigation, toolbar layout, and viewport spacing to desktop and mobile form factors using the Glazed Ceramic Studio tray-and-sheet layout on desktop and a full-bleed editing canvas on mobile.

#### Scenario: Desktop layout provides collapsible workspace sidebar
- **WHEN** the viewport runs in desktop layout mode
- **THEN** the system presents an outer tray surface holding a collapsible workspace sidebar on the left (using only implemented workspace controls and never displaying placeholder global search inputs) and a softly rounded lifted editor sheet on the right with integrated top bar controls and a pill-shaped mode switcher

#### Scenario: Desktop top bar displays shortcut tooltips
- **WHEN** a desktop user hovers over or focuses a top action bar icon button with a bound shortcut or action label
- **THEN** the system displays a tooltip containing the action label and, where applicable, the platform-appropriate keyboard shortcut hint

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the system removes outer tray margins and sheet corner rounding so the editor expands edge-to-edge, hides the persistent sidebar into a toggleable slide-in drawer, and applies system safe-area insets so controls remain unobstructed by notches or navigation bars

#### Scenario: Mobile top bar groups secondary actions into an overflow menu
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the top action bar keeps navigation, note creation, mode switching, and saving directly accessible while grouping secondary actions (import, export, theme selection, and language selection) into an overflow menu

### Requirement: WebView stylesheet compatibility and editor style isolation
The system SHALL keep shell styling compatible with the application's minimum supported platform WebViews and isolated from the embedded Markdown editor's styles.

#### Scenario: Shell styles render on minimum supported WebViews
- **WHEN** Nibdown runs on macOS 11+, Linux WebKitGTK 4.1+, iOS 14+, or Android API 24+ WebViews
- **THEN** shell layout, colors, and soft cool-toned elevation shadows render consistently using `hex` and `rgba` values without relying on unsupported cascade-layer syntax or wide-gamut color functions (such as `oklch()`), and Linux desktops provide legible sans-serif and CJK font fallbacks

#### Scenario: Shell styling coexists cleanly with embedded editor styles
- **WHEN** the user opens a Markdown document in rich-text editing mode
- **THEN** shell base styles and utility rules do not distort editor typography, toolbars, or popovers
