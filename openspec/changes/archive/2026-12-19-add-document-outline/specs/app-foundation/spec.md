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

#### Scenario: Mobile layout uses drawer navigation and safe-area insets
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the system removes outer tray margins and sheet corner rounding so the editor expands edge-to-edge, hides the persistent sidebar into a toggleable slide-in drawer with a pill-shaped `Files | Outline` segmented switch (auto-closing the drawer after selecting an outline heading), and applies system safe-area insets so controls remain unobstructed by notches or navigation bars

#### Scenario: Mobile top bar groups secondary actions into an overflow menu
- **WHEN** the viewport runs in mobile layout mode
- **THEN** the top action bar keeps navigation, note creation, mode switching, and saving directly accessible while grouping secondary actions (import, export, theme selection, and language selection) into an overflow menu
