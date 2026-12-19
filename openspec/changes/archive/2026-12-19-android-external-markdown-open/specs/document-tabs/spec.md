# Spec Delta

## MODIFIED Requirements

### Requirement: Multi-tab document session management
The system SHALL manage open Markdown documents as permanent tabs, preserving each tab's content, dirty state, save status, editor mode, and reading position independently.

#### Scenario: Opening a file creates a permanent tab
- **WHEN** the user clicks a file in the sidebar tree, picks a file via Open File, or opens an external Markdown file via system file association
- **THEN** the system opens the document as a permanent tab and activates it without replacing other open tabs

#### Scenario: Opening an already open file activates its existing tab
- **WHEN** the user opens a file path that already corresponds to an open tab
- **THEN** the system activates the existing tab instead of opening a duplicate tab

#### Scenario: Switching tabs never prompts for unsaved changes
- **WHEN** the user switches from a tab with unsaved edits to another tab
- **THEN** the system switches immediately without showing an unsaved confirmation dialog; if auto-save is enabled for a disk-backed writable tab, it initiates a background flush, and otherwise it preserves the in-memory draft and unsaved indicator on the previous tab

#### Scenario: Closing the active tab selects an adjacent tab
- **WHEN** the user closes the currently active tab while other tabs remain open
- **THEN** the system activates the nearest adjacent tab (preferring the next tab or the previous tab when closing the last tab), or enters the empty state when no tabs remain

#### Scenario: Android external open activates existing tab or opens a new permanent tab
- **WHEN** Nibdown on Android completes importing an external document during cold launch (after session restoration) or warm resume
- **THEN** the system activates the existing tab if a tab already matches the imported file path, or otherwise opens and activates a new permanent tab without discarding unsaved drafts in other open tabs
