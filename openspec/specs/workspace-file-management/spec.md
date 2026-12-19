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
The system SHALL provide a default app-scoped documents directory on mobile platforms and allow importing from and exporting to the system document picker, as well as importing Markdown and plain-text documents opened or shared externally on Android.

#### Scenario: Mobile app initializes default local documents directory
- **WHEN** the user launches Nibdown on iOS or Android for the first time or without an active document
- **THEN** the system initializes an app-scoped local documents directory so the user can create, list, and edit Markdown notes immediately

#### Scenario: Mobile user imports or exports a Markdown file
- **WHEN** a mobile user chooses to import an external `.md` file or export the current note via the system picker
- **THEN** the system reads the selected external document into the editable workspace or writes the current Markdown content to the chosen destination

#### Scenario: Android app imports external Markdown from View or Share intent
- **WHEN** Nibdown on Android receives a `.md`, `.markdown`, or `.txt` document (or a suffix-less document with a text MIME type) via an external View or Share intent (such as from WeChat) during cold launch or warm resume
- **THEN** the system reads the document from the incoming URI, normalizes `.txt` filenames to `.md`, imports the document into the app-scoped `notes/` root directory, refreshes the sidebar file tree, and opens it as an editable note

#### Scenario: Repeated external open reuses identical note without duplicates
- **WHEN** an external Android document is opened whose normalized filename already exists in `notes/` (or its incremented sibling sequence) with identical UTF-8 content
- **THEN** the system reuses the existing file path instead of creating a duplicate copy such as `name-1.md`

#### Scenario: Conflicting external open preserves existing edits with incremented name
- **WHEN** an external Android document is opened whose normalized filename already exists in `notes/` with different content
- **THEN** the system atomically writes the incoming content to the next available incremented filename (such as `name-1.md`) without overwriting existing local edits

#### Scenario: Invalid, binary, or oversized external file is rejected safely
- **WHEN** an external Android intent supplies an unsupported file type, invalid UTF-8 binary content, an unreadable URI, or a payload exceeding 10 MB
- **THEN** the system rejects the import without writing anything to `notes/` and displays a localized recoverable error notice in the active interface language

### Requirement: File and directory lifecycle operations
The system SHALL allow users to create, rename, and delete Markdown files and subdirectories within the active workspace or mobile documents directory.

#### Scenario: Create a new Markdown file
- **WHEN** the user creates a new note with a valid filename
- **THEN** the system creates the `.md` file on disk, refreshes the file list, and opens the new file in a new permanent active tab without discarding other open tabs

#### Scenario: Reject conflicting or invalid filenames
- **WHEN** the user attempts to create or rename a file to an empty name, an invalid path segment, or an existing sibling name
- **THEN** the system prevents the operation, preserves existing files untouched, and displays a clear error message

#### Scenario: Rename an open file or parent directory updates affected tabs
- **WHEN** the user renames a file or directory that contains one or more open tabs
- **THEN** the system guards any affected dirty tab before renaming (silently flushing when auto-save is enabled or prompting otherwise), refreshes the file list, and updates the affected tabs' paths, names, and parent directories in place without closing them

#### Scenario: Delete a file with confirmation
- **WHEN** the user requests deleting an existing file or directory and confirms the action in the confirmation dialog
- **THEN** the system cancels pending auto-saves for any open tabs matching the deleted path or residing within the deleted directory, removes the entry from disk, updates the file list, and closes the affected tabs (activating an adjacent tab or returning to the empty state)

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
- **WHEN** auto-save is enabled and the user closes a dirty disk-backed writable tab, renames an affected dirty tab, switches to a different workspace, closes the desktop window, or restarts to install an update
- **THEN** the system immediately flushes pending editor output and writes the affected disk-backed writable tab or tabs to disk without displaying the unsaved confirmation dialog once saving succeeds

#### Scenario: Switching tabs never blocks on confirmation dialog
- **WHEN** the user switches between open tabs, opens another file into a new tab, or imports a note into a new tab while another tab has unsaved edits
- **THEN** the system does not display the unsaved confirmation dialog; if auto-save is enabled on the departing disk-backed writable tab it flushes in the background, and otherwise it retains the unsaved draft in that tab

#### Scenario: Silently flush on window blur or mobile backgrounding
- **WHEN** auto-save is enabled, one or more disk-backed writable tabs have unsaved edits, and the application window loses focus or transitions to hidden visibility (such as switching apps on mobile)
- **THEN** the system immediately attempts to flush and persist all eligible dirty tabs to disk on a best-effort basis without blocking the user

#### Scenario: Prompt before discarding unsaved edits
- **WHEN** one or more targeted tabs have unsaved edits and auto-save is disabled, a targeted tab is untitled (no disk path), or an automatic flush fails, and the user closes those tabs, renames an affected dirty tab, switches workspaces, closes the desktop window, or restarts to install an update
- **THEN** the system prompts the user to save, discard, or cancel (showing the document name for a single dirty tab or the affected count and list summary for multiple dirty tabs) before completing the action

#### Scenario: Restore recent workspaces and files
- **WHEN** the user reopens the application
- **THEN** the system presents the persisted list of recently opened workspaces and files while filtering or flagging entries that no longer exist on disk
