# Spec Delta

## RENAMED Requirements
- FROM: `### Requirement: Four-platform application packaging and initialization`
- TO: `### Requirement: Cross-platform application packaging and initialization`

## MODIFIED Requirements

### Requirement: Cross-platform application packaging and initialization
The system SHALL initialize and run as a unified cross-platform application targeting Windows, macOS, Linux, iOS, and Android with shared frontend code and a native backend host.

#### Scenario: Application launches with a ready editing shell
- **WHEN** the user launches Nibdown on a supported desktop or mobile platform
- **THEN** the system renders the main application shell and initializes the local storage runtime without requiring network connectivity

#### Scenario: Application enforces least-privilege host capabilities
- **WHEN** the frontend runtime invokes host capabilities
- **THEN** the system permits only explicitly declared filesystem, dialog, and application protocol permissions and denies undeclared host privileges

#### Scenario: CI validates Linux desktop builds alongside Windows and macOS
- **WHEN** continuous integration runs desktop build checks on repository changes
- **THEN** the desktop build matrix compiles the Tauri application on Linux (`ubuntu-22.04`) in addition to Windows and macOS
