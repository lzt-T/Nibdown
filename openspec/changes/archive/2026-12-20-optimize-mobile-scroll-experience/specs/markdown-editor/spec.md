# Spec Delta

## MODIFIED Requirements

### Requirement: Document heading outline and quick navigation
The system SHALL generate a live, collapsible document outline from `H1`–`H6` Markdown headings, synchronize active-heading highlighting while scrolling, support jumping to any heading in both WYSIWYG and raw source modes, and expose a conflict-free desktop shortcut to toggle the outline panel.

#### Scenario: Extract headings while ignoring frontmatter and fenced code blocks
- **WHEN** the active document contains ATX (`#`–`######`) or Setext (`===` / `---`) headings alongside YAML/TOML frontmatter, fenced code blocks (```` ``` ```` or `~~~`) containing `#` lines, inline formatting syntax, or duplicate heading titles
- **THEN** the outline lists only real document headings in order, strips inline Markdown syntax for display, ignores frontmatter and fenced code block contents, normalizes indentation relative to the shallowest heading level present, and keeps duplicate headings unambiguously distinguishable by order and line number

#### Scenario: Jump to heading in WYSIWYG mode
- **WHEN** the user activates an outline item while editing in WYSIWYG mode
- **THEN** the editor smoothly scrolls the matching heading element (resolved by 0-based heading ordinal) into view with a comfortable top breathing offset

#### Scenario: Jump to heading in raw source mode
- **WHEN** the user activates an outline item while editing in raw Markdown source mode
- **THEN** the source editor scrolls the corresponding 1-based line into view, places the cursor at that line, and focuses the editor

#### Scenario: Highlight active heading while scrolling in either mode
- **WHEN** the user scrolls through a document containing headings in either WYSIWYG or raw source mode
- **THEN** the outline tracks the current reading position and highlights the active heading using the active accent capsule, keeping the active item visible within the outline list

#### Scenario: Collapse and expand outline sections without blocking navigation
- **WHEN** the user toggles a parent heading's chevron, activates the outline Collapse All / Expand All control, or scrolls into a heading inside a collapsed section
- **THEN** clicking a chevron toggles only that section's visibility while clicking the heading text always jumps to the heading; Collapse All collapses nested parent sections while preserving a single top-level document heading when deeper collapsible headings exist; scrolling into a hidden child highlights its nearest visible collapsed ancestor without forcibly expanding it; and collapse state resets when switching documents

#### Scenario: Display empty outline state when document has no headings
- **WHEN** the active document contains no Markdown headings, or no document is open
- **THEN** the outline panel displays a concise bilingual empty state when an empty-outline document is open, and disables the outline tab (or falls back to the Files tab) when no document is open

#### Scenario: Toggle outline with non-conflicting desktop shortcut
- **WHEN** a desktop user presses `Ctrl+Shift+L` (or `Cmd+Shift+L` on macOS) while a document is open
- **THEN** the sidebar opens to the Outline tab when collapsed or on the Files tab, switches back to the Files tab when the Outline tab is already visible, and avoids colliding with editor formatting shortcuts such as `Mod+Shift+O`

#### Scenario: Run scroll-spy only while outline is visible and isolate active-heading updates
- **WHEN** the outline view is hidden (desktop sidebar collapsed or on the Files tab, or mobile drawer closed or on the Files tab)
- **THEN** WYSIWYG and raw source editors SHALL NOT execute per-frame scroll-spy DOM queries or heading-position calculations while scrolling; when the outline view becomes visible, the active editor immediately synchronizes the current heading highlight without interrupting in-flight heading jumps; and active-heading index updates during scrolling SHALL NOT re-render the workspace shell, top bar, or editor panes
