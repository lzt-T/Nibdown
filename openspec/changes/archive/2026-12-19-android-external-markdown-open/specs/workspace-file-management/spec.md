# Spec Delta

## MODIFIED Requirements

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
