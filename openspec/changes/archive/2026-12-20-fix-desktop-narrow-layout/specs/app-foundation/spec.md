# Spec Delta

## MODIFIED Requirements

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
