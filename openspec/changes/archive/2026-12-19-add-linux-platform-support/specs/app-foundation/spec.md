# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Four-platform application packaging and initialization`
- TO: `### Requirement: Cross-platform application packaging and initialization`

## MODIFIED Requirements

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

### Requirement: WebView stylesheet compatibility and editor style isolation
The system SHALL keep shell styling compatible with the application's minimum supported platform WebViews and isolated from the embedded Markdown editor's styles.

#### Scenario: Shell styles render on minimum supported WebViews
- **WHEN** Nibdown runs on macOS 11+, Linux WebKitGTK 4.1+, iOS 14+, or Android API 24+ WebViews
- **THEN** shell layout, colors, and interactive states render consistently without relying on unsupported cascade-layer syntax or wide-gamut color functions, and Linux desktops provide legible sans-serif and CJK font fallbacks

#### Scenario: Shell styling coexists cleanly with embedded editor styles
- **WHEN** the user opens a Markdown document in rich-text editing mode
- **THEN** shell base styles and utility rules do not distort editor typography, toolbars, or popovers
