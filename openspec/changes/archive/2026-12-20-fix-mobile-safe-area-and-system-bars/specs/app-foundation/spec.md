# Spec Delta

## ADDED Requirements

### Requirement: Android native safe-area inset bridging and release retention
The system SHALL bridge Android `systemBars` and `displayCutout` insets into the WebView as CSS custom properties, replay cached insets across navigation and lifecycle transitions, preserve existing security boundaries, and retain the native bridge plugin under release shrinking.

#### Scenario: Native insets survive cold launch, resume, and rotation
- **WHEN** the Android app launches cold, resumes from background, commits a main-frame navigation, or changes orientation/navigation mode
- **THEN** the native layer applies and replays the latest CSS-pixel-converted safe-area insets to the WebView root and exposes a pull command for frontend startup fallback

#### Scenario: Safe-area bridge preserves CSP, capabilities, and release builds
- **WHEN** the Android release package is compiled with R8/ProGuard optimization enabled
- **THEN** the frontend Content Security Policy and host capability allowlist remain unchanged, and ProGuard rules retain `SystemUiPlugin` and its argument classes from stripping

## MODIFIED Requirements

### Requirement: Desktop and mobile adaptive layout
The system SHALL adapt its workspace navigation, toolbar layout, and viewport spacing to desktop and mobile form factors using the Glazed Ceramic Studio tray-and-sheet layout on desktop and a full-bleed editing canvas on mobile.

#### Scenario: Desktop layout provides collapsible workspace sidebar
- **WHEN** the viewport runs in desktop layout mode
- **THEN** the system presents an outer tray surface holding a collapsible workspace sidebar on the left—including a pill-shaped `Files | Outline` segmented switch while using only implemented workspace controls and never displaying placeholder global search inputs—and a softly rounded lifted editor sheet on the right with integrated top bar controls and a pill-shaped mode switcher

#### Scenario: Desktop top bar displays shortcut tooltips
- **WHEN** a desktop user hovers over or focuses a top action bar icon button with a bound shortcut or action label
- **THEN** the system displays a tooltip containing the action label and, where applicable, the platform-appropriate keyboard shortcut hint

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode on Android Edge-to-Edge (gesture bar, three-button navigation bar, or landscape cutout) or iOS
- **THEN** the system removes outer tray margins and sheet corner rounding so the editor expands edge-to-edge while preserving immersive system-bar overlays, hides the persistent sidebar into a toggleable slide-in drawer with a pill-shaped `Files | Outline` segmented switch (auto-closing the drawer after selecting an outline heading), and applies unified safe-area insets across the workspace root, active editor canvas (both rich-text and source cached slots with seamless sheet background), side drawer, bottom tab switcher, overflow menu, and toast notifications so interactive controls remain unobstructed by notches, gesture bars, or navigation bars

#### Scenario: Mobile top bar groups secondary actions into an overflow menu
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the top action bar keeps navigation, note creation, mode switching, and saving directly accessible while grouping secondary actions (import, export, theme selection, and language selection) into an overflow menu

### Requirement: Mobile virtual keyboard avoidance
The system SHALL adjust the active editor viewport when an on-screen virtual keyboard opens or resizes on mobile devices.

#### Scenario: Soft keyboard opens while editing on mobile
- **WHEN** the mobile user focuses the editor and the virtual keyboard opens
- **THEN** the system resizes or scrolls the editable container, resets Android's native bottom safe-area inset to `0` while the IME is visible so it does not stack twice above the keyboard, and offsets active toast notifications so the active cursor position, editor controls, and notifications remain visible above the keyboard without extra bottom gap
