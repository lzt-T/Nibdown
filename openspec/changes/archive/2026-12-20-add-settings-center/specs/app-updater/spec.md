# Spec Delta

## MODIFIED Requirements

### Requirement: Stable release update discovery
The system SHALL check only stable releases from the official GitHub Releases latest endpoint for the current platform, and SHALL notify the user only when a higher semantic version is available and has not been skipped.

#### Scenario: Startup silent check finds a newer stable version
- **WHEN** the application starts with automatic update checking enabled and a newer stable release is published that does not match the skipped version
- **THEN** the system shows a non-blocking update notification with an action to open update details and displays an indicator dot on the Settings entry (desktop top-bar gear button, mobile overflow trigger and Settings item, mobile drawer Settings row) and on the `About & Updates` category tab without starting any download

#### Scenario: Startup silent check skips a previously ignored version
- **WHEN** the application starts with automatic update checking enabled and the latest stable release matches the user's skipped version
- **THEN** the system completes the check silently without displaying a toast notification or indicator dot

#### Scenario: Manual check ignores skipped version state
- **WHEN** the user manually triggers "Check for Updates" and a newer stable release exists
- **THEN** the system opens the update dialog displaying the current version, target version, and release notes even if that version was previously skipped

#### Scenario: Application is already on the latest version
- **WHEN** the user manually triggers "Check for Updates" and no newer stable release is available
- **THEN** the system informs the user in the active interface language that the application is already up to date

### Requirement: Update preferences, controls, and bilingual UI parity
The system SHALL persist automatic check and skipped-version preferences, expose update controls from `Settings -> About & Updates` on desktop and mobile, and present all update text in both Simplified Chinese and English.

#### Scenario: Desktop and mobile overflow menus expose update controls
- **WHEN** the user opens `Settings -> About & Updates` on desktop or mobile
- **THEN** the panel displays the current application version (`Nibdown vX.Y.Z`), the "Check for Updates" action, and a toggle for automatic startup update checking, replacing the previous top-bar overflow menu entries

#### Scenario: User disables automatic startup checks
- **WHEN** the user turns off the automatic update check toggle and restarts the application
- **THEN** the preference persists across launches and the application sends no background update requests on startup

#### Scenario: User skips a version from the update dialog
- **WHEN** the user chooses "Skip this version" in the update dialog
- **THEN** the target version is persisted as skipped, the unread indicator dot is cleared, and startup checks remain silent until a higher stable version is published

#### Scenario: Update interface tracks active locale
- **WHEN** the user switches the interface language between `zh-CN` and `en-US`
- **THEN** menu labels, toast notifications, dialog titles, status messages, progress labels, permission guidance, and error text render in the active language
