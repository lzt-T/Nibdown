# Spec Delta

## MODIFIED Requirements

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
