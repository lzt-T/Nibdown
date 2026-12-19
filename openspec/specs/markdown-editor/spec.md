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
- **WHEN** the user launches the application for the first time (or with legacy persisted preferences lacking the auto-save setting) and later toggles auto-save from the desktop save dropdown menu or the mobile overflow menu
- **THEN** auto-save defaults to enabled, updates immediately for the active editing session, and persists the chosen state across restarts

#### Scenario: Debounced auto-save for disk-backed writable documents
- **WHEN** auto-save is enabled and the user stops editing a disk-backed, writable Markdown document for 1000 ms
- **THEN** the system automatically persists the latest serialized Markdown atomically to disk and transitions the top-bar status to saved without interrupting typing, cursor position, or undo history

#### Scenario: Skip auto-save for untitled or read-only documents
- **WHEN** the active document is untitled (has no disk path) or is read-only
- **THEN** the system SHALL NOT trigger automatic disk writes or open a Save As dialog while typing; untitled documents continue to require explicit saving

#### Scenario: Toggling auto-save on immediately saves pending edits
- **WHEN** the user switches auto-save from disabled to enabled while a disk-backed writable document has unsaved edits
- **THEN** the system immediately triggers a save for the pending changes

#### Scenario: Serialize overlapping writes without conflict
- **WHEN** additional edits arrive while an automatic or explicit save write is already in progress
- **THEN** the system allows at most one write operation in flight at a time and coalesces subsequent edits into a single follow-up write after the active write finishes

#### Scenario: Deduplicate auto-save failures and allow manual retry
- **WHEN** an automatic save fails due to write errors such as permission denial or disk failure
- **THEN** the system surfaces one recoverable error notice, marks the top-bar save control in an error/retry state, keeps the document dirty, and pauses further automatic retries until the user edits the document again or explicitly triggers retry/save

#### Scenario: Adaptive bilingual top-bar save control
- **WHEN** auto-save is enabled on a disk-backed writable document versus disabled or on an untitled document
- **THEN** the desktop top bar preserves its right-side control rhythm by displaying a calm status dropdown (saved, unsaved, saving, or soft-red retry on error) with `Save Now` and the `Auto-save` toggle when auto-save is enabled, or restoring the cobalt primary `Save` split button when auto-save is disabled or the document is untitled; the mobile top bar places the `Auto-save` toggle inside the overflow menu and adapts the save icon state accordingly, with synchronized `zh-CN` and `en-US` labels
