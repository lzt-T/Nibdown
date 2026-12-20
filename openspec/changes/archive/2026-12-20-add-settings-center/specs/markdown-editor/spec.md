# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
