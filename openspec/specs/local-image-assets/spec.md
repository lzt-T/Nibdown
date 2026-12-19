# local-image-assets Specification

## Purpose

Defines local image ingestion, portable relative Markdown path storage, bidirectional URI mapping, and strict path-containment enforcement for Nibdown's custom image protocol.

## Requirements

### Requirement: Local image ingestion into document assets directory
The system SHALL persist pasted, dropped, or file-selected images to a local `assets` directory alongside the active Markdown document and insert a custom protocol image reference.

#### Scenario: Paste or drop an image into an active document
- **WHEN** the user pastes, drops, or selects a supported image file under the configured maximum size limit
- **THEN** the system saves the image bytes into `<current-document-dir>/assets/` with a collision-safe filename and returns a `nibdown-file:` URI for immediate preview

#### Scenario: Reject oversized or unsupported image uploads
- **WHEN** the user attempts to insert an image exceeding the maximum allowed size or having an unsupported/non-image format
- **THEN** the system aborts persistence, keeps disk clean, and displays a clear validation error

#### Scenario: Require saved document location before persisting local assets
- **WHEN** the user inserts a local image into an untitled buffer that has not yet been saved to disk
- **THEN** the system prompts the user to save or choose a location for the document before writing relative image assets

### Requirement: Bidirectional portable Markdown path mapping
The system SHALL store portable relative image paths in Markdown files on disk while translating authorized local image paths to `nibdown-file:` URIs for rendering.

#### Scenario: Load document containing relative image paths
- **WHEN** the user opens a `.md` file containing relative image links such as `./assets/photo.png` or `assets/photo.png`
- **THEN** the editor resolves each authorized relative image path to a `nibdown-file:` URI for WYSIWYG preview without altering the stored file on disk

#### Scenario: Persist or view source with portable relative paths
- **WHEN** the user saves the document or switches to raw Markdown source mode
- **THEN** the system converts active `nibdown-file:` image URIs belonging to the document back into standard portable relative paths such as `./assets/<filename>` while leaving remote `https://` URLs untouched

### Requirement: Path-confined custom protocol serving
The system SHALL serve local images over the `nibdown-file:` protocol exclusively from canonical paths inside the currently authorized workspace or document directories.

#### Scenario: Serve authorized local image
- **WHEN** the WebView requests an image via `nibdown-file:` whose canonical path resides within the active workspace root, active document directory, or mobile app documents directory
- **THEN** the system responds with the image bytes and the matching image MIME type

#### Scenario: Serve authorized POSIX image with percent-encoded leading slash
- **WHEN** a Linux or macOS WebView requests an authorized local image via a percent-encoded POSIX URI path such as `/%2Fhome%2Fuser%2Fnotes%2Fassets%2Fpic.png`
- **THEN** the system decodes and collapses redundant leading slashes before canonical authorization, then responds with the image bytes and matching image MIME type

#### Scenario: Block path traversal and unauthorized file access
- **WHEN** a `nibdown-file:` request targets a path containing `..` traversal, a symbolic link escaping authorized roots, a non-image file, or a location outside authorized directories
- **THEN** the system rejects the request with a forbidden or not-found status and never reads or returns the target file bytes
