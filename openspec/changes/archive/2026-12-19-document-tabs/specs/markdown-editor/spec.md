# Spec Delta

## MODIFIED Requirements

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

### Requirement: Configurable automatic saving and status feedback
The system SHALL provide an auto-save preference enabled by default, persisted across sessions and shared across desktop and mobile, with debounced serialized writes, silent error deduplication, manual retry, and bilingual top-bar status feedback.

#### Scenario: Auto-save enabled by default and persists toggle across sessions
- **WHEN** the user launches the application for the first time (or with legacy persisted preferences lacking the auto-save setting) and later toggles auto-save from the desktop save dropdown menu or the mobile overflow menu
- **THEN** auto-save defaults to enabled, updates immediately for the active editing session, and persists the chosen state across restarts

#### Scenario: Debounced auto-save for disk-backed writable documents
- **WHEN** auto-save is enabled and the user stops editing a disk-backed, writable Markdown document for 1000 ms
- **THEN** the system automatically persists the latest serialized Markdown atomically to disk and transitions the top-bar status to saved without interrupting typing, cursor position, or undo history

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
- **THEN** the desktop top bar preserves its right-side control rhythm by displaying a calm status dropdown reflecting the active tab (saved, unsaved, saving, or soft-red retry on error) with `Save Now` and the `Auto-save` toggle when auto-save is enabled, or restoring the cobalt primary `Save` split button when auto-save is disabled or the active tab is untitled; the mobile top bar places the `Auto-save` toggle inside the overflow menu and adapts the save icon state accordingly, with synchronized `zh-CN` and `en-US` labels
