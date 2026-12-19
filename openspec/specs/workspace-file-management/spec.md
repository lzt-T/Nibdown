# workspace-file-management Specification

## Purpose

Defines unified local workspace and Markdown file management across desktop filesystems (folder tree and single files) and mobile sandboxes (app-scoped directory and system document import/export).

## Requirements

### Requirement: Desktop workspace folder tree management
The system SHALL allow desktop users to open a local folder as a workspace and browse its hierarchical Markdown file tree.

#### Scenario: Open local folder as workspace
- **WHEN** a desktop user selects a valid local folder to open
- **THEN** the system scans the directory recursively, skips `.git`, `node_modules`, and hidden directories, and displays `.md` and `.markdown` files alongside non-empty folders in the workspace tree

#### Scenario: Open single standalone Markdown file
- **WHEN** a desktop user opens a single `.md` or `.markdown` file outside an active folder workspace
- **THEN** the system loads that file directly into the editor without requiring a workspace folder

### Requirement: Mobile app-scoped directory and system picker import/export
The system SHALL provide a default app-scoped documents directory on mobile platforms and allow importing from and exporting to the system document picker.

#### Scenario: Mobile app initializes default local documents directory
- **WHEN** the user launches Nibdown on iOS or Android for the first time or without an active document
- **THEN** the system initializes an app-scoped local documents directory so the user can create, list, and edit Markdown notes immediately

#### Scenario: Mobile user imports or exports a Markdown file
- **WHEN** a mobile user chooses to import an external `.md` file or export the current note via the system picker
- **THEN** the system reads the selected external document into the editable workspace or writes the current Markdown content to the chosen destination

### Requirement: File and directory lifecycle operations
The system SHALL allow users to create, rename, and delete Markdown files and subdirectories within the active workspace or mobile documents directory.

#### Scenario: Create a new Markdown file
- **WHEN** the user creates a new note with a valid filename
- **THEN** the system creates the `.md` file on disk, refreshes the file list, and opens the new file in the editor

#### Scenario: Reject conflicting or invalid filenames
- **WHEN** the user attempts to create or rename a file to an empty name, an invalid path segment, or an existing sibling name
- **THEN** the system prevents the operation, preserves existing files untouched, and displays a clear error message

#### Scenario: Delete a file with confirmation
- **WHEN** the user requests deleting an existing file and confirms the action in the confirmation dialog
- **THEN** the system removes the file from disk, updates the file list, and clears or switches the active editor state if the deleted file was open

#### Scenario: Desktop tree exposes context and overflow menus
- **WHEN** a desktop user right-clicks a workspace tree node or activates its trailing more-actions trigger
- **THEN** the system opens an action menu offering new note, new folder, rename, and delete for directories, or rename and delete for Markdown files

#### Scenario: Mobile note list consolidates destructive actions into a menu
- **WHEN** a mobile user views notes in the slide-in drawer
- **THEN** each note row keeps direct tap reserved for opening the note and consolidates rename and delete into a single more-actions menu to prevent accidental taps

#### Scenario: Busy lifecycle dialogs prevent accidental dismissal
- **WHEN** a file creation, rename, or deletion request is actively executing in its dialog
- **THEN** clicking outside the dialog or pressing `Escape` does not dismiss the dialog until the operation completes or fails

### Requirement: Atomic file persistence and error recovery
The system SHALL persist Markdown document edits atomically to prevent partial writes or data loss on disk.

#### Scenario: Save document atomically
- **WHEN** the user saves an edited Markdown file
- **THEN** the system writes the full UTF-8 content to a temporary file in the target directory and atomically replaces the target file before marking the document clean

#### Scenario: Handle disk write failure
- **WHEN** saving fails due to permission denial, missing directory, or insufficient disk space
- **THEN** the system keeps the unsaved in-memory content intact, retains the dirty state, and presents a recoverable error notice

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
