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

#### Scenario: Application icon aligns with the Glazed Ceramic Studio palette
- **WHEN** the application icons are generated and bundled for desktop or mobile platforms
- **THEN** the icons display the Nibdown editorial serif `N` and cobalt cursor mark using the Glazed Ceramic Studio porcelain, deep ink, and cobalt palette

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
- **THEN** the system presents an outer tray surface holding a collapsible workspace sidebar on the left—including a pill-shaped `Files | Outline` segmented switch while using only implemented workspace controls and never displaying placeholder global search inputs—and a softly rounded lifted editor sheet on the right with integrated top bar controls and a pill-shaped mode switcher

#### Scenario: Desktop top bar displays shortcut tooltips
- **WHEN** a desktop user hovers over or focuses a top action bar icon button with a bound shortcut or action label
- **THEN** the system displays a tooltip containing the action label and, where applicable, the platform-appropriate keyboard shortcut hint

#### Scenario: Desktop window enforces a usable minimum width
- **WHEN** the user resizes the Nibdown window on a desktop operating system
- **THEN** the window prevents shrinking below `480` CSS pixels wide (and `540` CSS pixels tall) while keeping platform mobile detection tied exclusively to mobile operating systems rather than window width

#### Scenario: Narrow desktop viewports present the workspace sidebar as an overlay drawer
- **WHEN** a desktop window narrows below `768px` wide
- **THEN** the docked sidebar auto-collapses so the editor sheet occupies the full window width, toggling the sidebar or outline opens the full desktop workspace/outline panel as a left overlay drawer with a backdrop (dismissible via file/heading selection, backdrop click, or `Escape`) while preserving the desktop file tree, context menus, document tabs, and keyboard shortcuts, and widening the window back to `768px` or above restores the prior docked sidebar preference

#### Scenario: Desktop top bar adapts to available sheet width without overlapping controls
- **WHEN** the desktop editor sheet changes width due to window resizing or sidebar toggling
- **THEN** the desktop top bar adapts to its own rendered width without relying on CSS `@container` queries—preserving the centered symmetric 3-column layout with parent path label at `>= 620px`, switching to a flex space-between layout without the secondary parent path label at `440px–619px`, and folding secondary file and theme actions into an overflow menu with an icon-only save control below `440px`—so visible controls never overlap or clip

#### Scenario: Narrow desktop viewports tighten editor horizontal padding
- **WHEN** a desktop window is narrower than `768px`
- **THEN** both rich-text and source editor canvases reduce their outer horizontal padding so prose and code blocks retain readable line width

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode on Android Edge-to-Edge (gesture bar, three-button navigation bar, or landscape cutout) or iOS
- **THEN** the system removes outer tray margins and sheet corner rounding so the editor expands edge-to-edge while preserving immersive system-bar overlays, hides the persistent sidebar into a toggleable slide-in drawer with a pill-shaped `Files | Outline` segmented switch (auto-closing the drawer after selecting an outline heading), and applies unified safe-area insets across the workspace root, active editor canvas (both rich-text and source cached slots with seamless sheet background), side drawer, bottom tab switcher, overflow menu, and toast notifications so interactive controls remain unobstructed by notches, gesture bars, or navigation bars

#### Scenario: Mobile top bar groups secondary actions into an overflow menu
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the top action bar keeps navigation, note creation, mode switching, and saving directly accessible while grouping secondary actions (import, export, theme selection, and language selection) into an overflow menu

#### Scenario: Touch mobile viewports use native auto-hiding overlay scrollbars
- **WHEN** the application runs on a touch-primary mobile viewport (lacking fine-pointer hover capability)
- **THEN** custom thin desktop scrollbar styles (`scrollbar-width`, `scrollbar-color`, and `::-webkit-scrollbar`) SHALL NOT be applied so the platform WebView renders native auto-hiding overlay scrollbars that reserve zero permanent layout width and follow the resolved light/dark `color-scheme`, while fine-pointer desktop viewports retain the custom thin scrollbar appearance

### Requirement: Mobile virtual keyboard avoidance
The system SHALL adjust the active editor viewport when an on-screen virtual keyboard opens or resizes on mobile devices.

#### Scenario: Soft keyboard opens while editing on mobile
- **WHEN** the mobile user focuses the editor and the virtual keyboard opens
- **THEN** the system resizes or scrolls the editable container, resets Android's native bottom safe-area inset to `0` while the IME is visible so it does not stack twice above the keyboard, and offsets active toast notifications so the active cursor position, editor controls, and notifications remain visible above the keyboard without extra bottom gap

### Requirement: Accessible overlay behavior and notification queue
The system SHALL provide accessible modal dialogs, drawers, menus, and queued toast notifications across desktop and mobile shell controls.

#### Scenario: Modal dialog traps focus and dismisses with Escape when idle
- **WHEN** a modal dialog or slide-in drawer is open and no blocking async action is in progress
- **THEN** keyboard focus stays trapped inside the active overlay, pressing `Escape` closes it with a smooth transition, and focus returns to the invoking control

#### Scenario: Multiple notifications display as a non-overlapping queue
- **WHEN** multiple informational or error notices are triggered in rapid succession
- **THEN** the system displays them in a managed notification queue without prematurely dropping unread error notices

#### Scenario: Mobile drawers animate with compositor-only keyframes and synced timing
- **WHEN** the mobile user opens or closes the side navigation drawer or bottom tab switcher
- **THEN** both the drawer panel and backdrop animate exclusively with dedicated `transform` and `opacity` keyframes (without inheriting global `enter`/`exit` keyframes or `filter: blur(0)`), share synchronized open/close durations and easing, and avoid unnecessary touch auto-focus jitter

#### Scenario: Toggling mobile drawers does not re-render the active editor canvas
- **WHEN** the mobile user toggles the side navigation drawer or bottom tab switcher while a document is open
- **THEN** the workspace top bar and active editor canvas do not synchronously re-render solely because drawer visibility changed

### Requirement: WebView stylesheet compatibility and editor style isolation
The system SHALL keep shell styling compatible with the application's minimum supported platform WebViews and isolated from the embedded Markdown editor's styles.

#### Scenario: Shell styles render on minimum supported WebViews
- **WHEN** Nibdown runs on macOS 11+, Linux WebKitGTK 4.1+, iOS 14+, or Android API 24+ WebViews
- **THEN** shell layout, colors, and soft cool-toned elevation shadows render consistently using `hex` and `rgba` values without relying on unsupported cascade-layer syntax or wide-gamut color functions (such as `oklch()`), and Linux desktops provide legible sans-serif and CJK font fallbacks

#### Scenario: Shell styling coexists cleanly with embedded editor styles
- **WHEN** the user opens a Markdown document in rich-text editing mode
- **THEN** shell base styles and utility rules do not distort editor typography, toolbars, or popovers

#### Scenario: Build-time layer flattening does not re-process pre-flattened editor styles
- **WHEN** the production frontend bundle is compiled
- **THEN** the CSS bundle contains no residual `@layer` declarations, pre-flattened third-party editor styles (such as `zt-react-milkdown/style.css`) are not subjected to a second cascade-layer flattening pass that inflates `:not(#\#)` selector depth, and Nibdown's editor canvas overrides remain effective

#### Scenario: Flattened base resets never outrank editor or utility styles
- **WHEN** the production frontend stylesheet containing Tailwind cascade layers is flattened
- **THEN** base reset (Preflight) selectors and extracted pure custom-property layers emit zero `:not(#\#)` wrappers, cascade precedence preserves `properties < theme < base < components < utilities < unlayered`, total selector specificity depth stays bounded (never exceeding unlayered rules at 3 `:not(#\#)` wrappers), and embedded editor typography, spacing, borders, and canvas overrides remain intact without regressing mobile drawer performance

### Requirement: Android external Markdown intent integration
The system SHALL declare WeChat-compatible Android View and Share intent filters for Markdown and text documents without wildcard MIME noise, stage incoming content URIs immediately, clean up staged data after consumption, and preserve existing security boundaries.

#### Scenario: Android manifest declares WeChat-compatible Markdown intent filters without wildcard noise
- **WHEN** the Android application package is inspected or queried by the Android system resolver
- **THEN** the main activity accepts `ACTION_VIEW` (for `content` and `file` schemes) and `ACTION_SEND` (without URI scheme restrictions) for `text/markdown`, `text/x-markdown`, `text/plain`, and `application/octet-stream`, and does not declare a catch-all `*/*` MIME filter

#### Scenario: External content URI is staged immediately and cleaned up without relaxing security boundaries
- **WHEN** the Android app receives an external document intent during cold launch or warm resume
- **THEN** the native layer immediately reads, validates, and stages accepted content into app-private cache storage while the temporary URI grant is active, removes the staged file after consumption, keeps the frontend Content Security Policy unchanged, and retains ProGuard/R8 rules preventing release stripping of the native bridge plugin

### Requirement: Android native safe-area inset bridging and release retention
The system SHALL bridge Android `systemBars` and `displayCutout` insets into the WebView as CSS custom properties, replay cached insets across navigation and lifecycle transitions, preserve existing security boundaries, and retain the native bridge plugin under release shrinking.

#### Scenario: Native insets survive cold launch, resume, and rotation
- **WHEN** the Android app launches cold, resumes from background, commits a main-frame navigation, or changes orientation/navigation mode
- **THEN** the native layer applies and replays the latest CSS-pixel-converted safe-area insets to the WebView root and exposes a pull command for frontend startup fallback

#### Scenario: Safe-area bridge preserves CSP, capabilities, and release builds
- **WHEN** the Android release package is compiled with R8/ProGuard optimization enabled
- **THEN** the frontend Content Security Policy and host capability allowlist remain unchanged, and ProGuard rules retain `SystemUiPlugin` and its argument classes from stripping
