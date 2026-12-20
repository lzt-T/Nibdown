# markdown-editor Specification

## Purpose

Defines the rich WYSIWYG Markdown editing experience, lossless WYSIWYG-to-source mode switching, save workflow coordination, and read-only protection in Nibdown.

## Requirements

### Requirement: WYSIWYG Markdown editing experience
The system SHALL provide a WYSIWYG Markdown editor supporting CommonMark, GFM, KaTeX math, syntax-highlighted code blocks, CJK-friendly formatting, slash commands, selection toolbar, and in-document find and replace.

#### Scenario: Open and edit rich Markdown content
- **WHEN** the user opens a `.md` file containing headings, GFM tables, task lists, math equations, or fenced code blocks
- **THEN** the editor renders the formatted content inline and allows direct WYSIWYG editing with in-document `Ctrl/Cmd+F` search and replace

#### Scenario: Configure shortcut mode without host collision
- **WHEN** the editor initializes on desktop or mobile
- **THEN** the editor applies a non-conflicting formatting shortcut modifier mode and preserves host application shortcuts such as save

### Requirement: Lossless WYSIWYG and raw source mode switching
The system SHALL allow users to toggle between WYSIWYG view and raw Markdown source view while preserving document content and dirty state.

#### Scenario: Toggle from WYSIWYG to source mode and back without edits
- **WHEN** the user switches a clean document from WYSIWYG mode to raw Markdown source mode and switches back without making changes
- **THEN** the system preserves the document content and keeps the document clean without triggering false unsaved state

#### Scenario: Edits in source mode sync back to WYSIWYG
- **WHEN** the user modifies Markdown syntax in source mode and switches back to WYSIWYG mode
- **THEN** the editor renders the updated Markdown structure and preserves the unsaved dirty state until saved

#### Scenario: Preserve editor mode and scroll position per tab
- **WHEN** the user sets one tab to raw source mode or scrolls to a position in either mode, switches to another tab, and later switches back
- **THEN** the system restores the returning tab's own editor mode, scroll position, and active outline heading without affecting other tabs

### Requirement: Explicit save and debounced dirty tracking
The system SHALL track document modifications with debounced updates, flush pending edits immediately when the user triggers an explicit save (canceling any pending auto-save debounce), and preserve edits made while an asynchronous write is in flight without corrupting content, dirty state, cursor position, or undo history.

#### Scenario: Save via keyboard shortcut or save button
- **WHEN** the user presses `Ctrl+S` (or `Cmd+S` on macOS) or activates the explicit Save / Save Now control while edits exist
- **THEN** the system cancels any pending auto-save timer, flushes any pending debounced editor output, writes the serialized Markdown to disk (or opens Save As for an untitled document), and clears the unsaved indicator only if no newer edits arrived during the write

#### Scenario: Edits typed during asynchronous save remain dirty and intact
- **WHEN** the user continues typing in the editor while a save request is still writing an earlier snapshot to disk
- **THEN** completing that earlier write SHALL NOT overwrite the newer editor text, reset cursor or undo history, or clear the unsaved indicator; the document remains dirty until the newer content is persisted

### Requirement: Read-only protection for unwritable files
The system SHALL switch the editor into read-only mode when the opened file cannot be modified on disk.

#### Scenario: Open a read-only Markdown file
- **WHEN** the user opens a file that lacks write permission
- **THEN** the system displays a read-only indicator, disables destructive edits and save actions, and continues allowing reading and in-document search

### Requirement: Configurable automatic saving and status feedback
The system SHALL provide an auto-save preference enabled by default, persisted across sessions and shared across desktop and mobile, with debounced serialized writes, silent error deduplication, manual retry, and bilingual top-bar status feedback.

#### Scenario: Auto-save enabled by default and persists toggle across sessions
- **WHEN** the user launches the application for the first time (or with legacy persisted preferences lacking the auto-save setting) and later toggles auto-save from `Settings -> Files & Storage` or the desktop save dropdown quick toggle
- **THEN** auto-save defaults to enabled, stays synchronized between Settings and the desktop save dropdown, updates immediately for the active editing session, and persists the chosen state across restarts

#### Scenario: Debounced auto-save for disk-backed writable documents
- **WHEN** auto-save is enabled and the user stops editing a disk-backed, writable Markdown document for the configured auto-save delay (`500ms`, `1000ms` default, or `3000ms`)
- **THEN** the system automatically persists the latest serialized Markdown atomically to disk and transitions the top-bar status to saved without interrupting typing, cursor position, or undo history; when auto-save is disabled, the delay selector is inactive

#### Scenario: Isolate auto-save timers and queues per tab
- **WHEN** the user edits multiple disk-backed writable tabs rapidly and switches between them
- **THEN** each tab maintains its own debounce timer, single-flight serialized write queue, save status, and error deduplication state so background persistence for a previous tab never corrupts or clears the status of another tab

#### Scenario: Skip auto-save for untitled or read-only documents
- **WHEN** a tab is untitled (has no disk path) or is read-only
- **THEN** the system SHALL NOT trigger automatic disk writes or open a Save As dialog while typing; untitled documents continue to require explicit saving

#### Scenario: Toggling auto-save on immediately saves pending edits
- **WHEN** the user switches auto-save from disabled to enabled while one or more disk-backed writable tabs have unsaved edits
- **THEN** the system immediately triggers saving for all pending disk-backed writable dirty tabs

#### Scenario: Serialize overlapping writes without conflict
- **WHEN** additional edits arrive while an automatic or explicit save write is already in progress for a tab
- **THEN** the system allows at most one write operation in flight per tab at a time and coalesces subsequent edits into a single follow-up write after the active write finishes

#### Scenario: Deduplicate auto-save failures and allow manual retry
- **WHEN** an automatic save fails for a tab due to write errors such as permission denial or disk failure
- **THEN** the system surfaces one recoverable error notice for that tab, marks that tab's save status in an error/retry state, keeps the tab dirty, and pauses further automatic retries for that tab until the user edits it again or explicitly triggers retry/save

#### Scenario: Adaptive bilingual top-bar save control
- **WHEN** auto-save is enabled on the active disk-backed writable tab versus disabled or on an untitled tab
- **THEN** the desktop top bar preserves its right-side control rhythm by displaying a calm status dropdown reflecting the active tab (saved, unsaved, saving, or soft-red retry on error) with `Save Now` and the synchronized `Auto-save` quick toggle when auto-save is enabled, or restoring the cobalt primary `Save` split button when auto-save is disabled or the active tab is untitled; the mobile top bar adapts the save icon state accordingly while exposing the `Auto-save` toggle inside `Settings -> Files & Storage` instead of the overflow menu, with synchronized `zh-CN` and `en-US` labels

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

### Requirement: Configurable editor typography, layout width, default mode, and source view options
The system SHALL allow users to configure body font size, desktop reading page width, default view mode for newly opened or created documents, and live source editor display toggles without remounting active editors or losing editing state.

#### Scenario: Adjust body font size proportionally across WYSIWYG and source views
- **WHEN** the user selects a body font size from `14`, `15`, `16` (default), `18`, or `20` px in `Settings -> Editor`
- **THEN** the WYSIWYG body text updates immediately with headings, inline code, and math scaling proportionally, and the raw source view updates to `max(12, fontSize - 2)` px so the default `16px` body preserves the `14px` source size

#### Scenario: Adjust reading page width on desktop while keeping mobile full-width
- **WHEN** a desktop user selects `compact` (`720px`), `standard` (`820px`, default), `wide` (`960px`), or `full` (`100%`) reading page width in `Settings -> Editor`
- **THEN** both WYSIWYG and raw source content areas update their maximum width live without losing scroll context or undo history, while mobile viewports remain full-width and hide the page width setting

#### Scenario: Apply default editor mode only to newly opened or created tabs
- **WHEN** the user changes the default editor mode between `wysiwyg` (default) and `source` in `Settings -> Editor` and then opens a new file or creates a new note
- **THEN** the newly opened or created tab starts in the configured default mode, while tabs that are already open keep their current individual mode unchanged

#### Scenario: Toggle source editor line wrapping and line numbers live
- **WHEN** the user toggles `Line Wrap` (default enabled) or `Show Line Numbers` (default disabled) in `Settings -> Editor`
- **THEN** active and newly opened raw source editors apply or remove wrapping and line-number gutters immediately without resetting document text, cursor position, selection, or undo history
