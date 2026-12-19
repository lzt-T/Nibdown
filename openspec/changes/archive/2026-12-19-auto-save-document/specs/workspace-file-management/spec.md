# Spec Delta

## MODIFIED Requirements

### Requirement: Unsaved changes guard and recent history
The system SHALL guard against accidental loss of unsaved changes—silently flushing disk-backed writable documents when auto-save is enabled and falling back to a confirmation prompt when manual confirmation is required or flushing fails—and remember recently opened workspaces and files across sessions.

#### Scenario: Silently flush backed document when auto-save is enabled
- **WHEN** auto-save is enabled, the active disk-backed writable document has unsaved edits, and the user switches to another file, opens a different workspace, imports a note, renames the active file, or closes the desktop window
- **THEN** the system immediately flushes pending editor output and writes the document to disk without displaying the unsaved confirmation dialog once the save succeeds

#### Scenario: Silently flush on window blur or mobile backgrounding
- **WHEN** auto-save is enabled, the active disk-backed writable document has unsaved edits, and the application window loses focus or transitions to hidden visibility (such as switching apps on mobile)
- **THEN** the system immediately attempts to flush and persist pending edits to disk on a best-effort basis without blocking the user

#### Scenario: Prompt before discarding unsaved edits
- **WHEN** the active document has unsaved edits and auto-save is disabled, the document is untitled (no disk path), or an automatic flush fails, and the user switches to another file, opens a different workspace, imports a note, renames the active file, or closes the desktop window
- **THEN** the system prompts the user to save, discard, or cancel before leaving the modified document

#### Scenario: Restore recent workspaces and files
- **WHEN** the user reopens the application
- **THEN** the system presents the persisted list of recently opened workspaces and files while filtering or flagging entries that no longer exist on disk
