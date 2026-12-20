# document-tabs Specification

## Purpose

Lets users keep multiple Markdown documents open concurrently in permanent tabs, switch between them without losing unsaved drafts or reading position across desktop and mobile, and restore workspace tab sessions across restarts.

## Requirements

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

### Requirement: Desktop tray-integrated tab bar and interactions
The system SHALL render a desktop tab bar on the tray surface fused above the floating editor sheet whenever at least one document is open, hiding it only in the empty state.

#### Scenario: Active tab fuses with the floating sheet and eliminates duplicate title
- **WHEN** one or more documents are open on desktop
- **THEN** the tab bar stays visible (including for a single open tab to prevent vertical shift), the active tab visually fuses with the editor sheet surface below, and the top bar inside the sheet omits the duplicate large document title while retaining the parent path subtitle and read-only badge

#### Scenario: Empty state hides the desktop tab bar
- **WHEN** the user closes all open tabs so no document is active
- **THEN** the system hides the tab bar and displays the empty document view with the default top bar header

#### Scenario: Tab status indicators and direct manipulation
- **WHEN** a desktop user views or interacts with tabs in the tab bar
- **THEN** dirty tabs display the cobalt unsaved dot, read-only tabs display a read-only indicator, users can close a tab via its close button or middle-click, drag tabs to reorder them, and click the trailing `+` button to create a new note

#### Scenario: Tab context menu supports bulk closing
- **WHEN** a desktop user right-clicks a tab
- **THEN** the system presents a bilingual context menu with Close, Close Others, Close to the Right, and Close All, running dirty-tab guards only for affected dirty tabs

#### Scenario: Overflow scrolling and open-documents dropdown
- **WHEN** the total width of open desktop tabs exceeds the tab bar width
- **THEN** the tab strip supports horizontal scrolling (including mouse-wheel horizontal scroll), keeps the active tab scrolled into view, and provides a trailing dropdown listing all open tabs for quick jumping and closing

### Requirement: Desktop tab keyboard shortcuts
The system SHALL provide desktop keyboard shortcuts for closing, cycling, and jumping between open tabs without colliding with editor or host shortcuts.

#### Scenario: Close active tab with shortcut
- **WHEN** a desktop user presses `Ctrl+W` (or `Cmd+W` on macOS) while at least one tab is open
- **THEN** the system prevents the host webview from closing the window and triggers the guarded close flow for the active tab

#### Scenario: Cycle through tabs sequentially
- **WHEN** a desktop user presses `Ctrl+Tab` or `Ctrl+Shift+Tab` while multiple tabs are open
- **THEN** the system activates the next or previous tab in wrap-around order

#### Scenario: Jump directly to a tab by index
- **WHEN** a desktop user presses `Ctrl+1` through `Ctrl+9` (or `Cmd+1` through `Cmd+9` on macOS)
- **THEN** the system activates the corresponding 1-based tab position when it exists (with `9` activating the last tab when fewer or more tabs are handled consistently) without conflicting with `Ctrl/Cmd+S`, `Ctrl/Cmd+O`, `Ctrl/Cmd+Shift+L`, or editor formatting shortcuts

### Requirement: Mobile open-documents switcher
The system SHALL expose open tabs on mobile through a top-bar document switcher trigger with a count badge instead of a horizontal tab strip.

#### Scenario: Mobile top bar displays switcher trigger and open count
- **WHEN** one or more documents are open on mobile
- **THEN** the top bar omits the horizontal tab strip and turns the document title into a clickable trigger displaying the open tab count badge

#### Scenario: Switch, close, or create notes from the mobile switcher
- **WHEN** a mobile user taps the top-bar document switcher trigger
- **THEN** the system opens a lightweight panel listing all open tabs with unsaved indicators, allowing the user to activate any tab, close individual tabs (with dirty-tab guard when needed), or create a new note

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
