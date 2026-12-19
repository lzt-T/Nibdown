# Spec Delta

## MODIFIED Requirements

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
