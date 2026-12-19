# Spec Delta

## MODIFIED Requirements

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
