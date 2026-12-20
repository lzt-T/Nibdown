# Spec Delta

## MODIFIED Requirements

### Requirement: Workspace-scoped tab session persistence and restoration
The system SHALL persist open disk-backed tab file paths and the active file path per workspace context across restarts and restore valid files lazily.

#### Scenario: Restore persisted tabs on startup or workspace reopen
- **WHEN** the user restarts the app or reopens a previously used workspace folder with session restoration enabled (default)
- **THEN** the system filters out persisted paths that no longer exist on disk, restores the remaining tabs in order, loads the active tab content immediately, and defers reading inactive restored tabs until their first activation

#### Scenario: Skip restoration when disabled in Settings
- **WHEN** the user disables `Restore open tabs` in `Settings -> Files & Storage` and subsequently restarts the app or opens a workspace folder
- **THEN** the system skips restoring persisted tab sessions and falls back directly to opening the first Markdown file in the workspace tree or showing the empty state when none exists; re-enabling the preference resumes normal restoration on subsequent launches or workspace switches

#### Scenario: Skip untitled drafts and bound persisted sessions
- **WHEN** the system persists tab sessions for workspaces or the standalone no-workspace context
- **THEN** untitled documents without disk paths are excluded from persistence and the stored session history is bounded to prevent unbounded local storage growth

#### Scenario: Fall back cleanly when no persisted tabs remain valid
- **WHEN** a workspace has no saved tab session or all persisted file paths have been deleted or moved
- **THEN** the system falls back to opening the first Markdown file in the workspace tree or showing the empty state when none exists
