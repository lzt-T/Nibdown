# app-updater Specification

## Purpose

Provides unified, local-first in-app update checking, verified downloading, installation handoff, and bilingual update controls for Nibdown on desktop platforms (Windows, macOS, and Linux) and Android using direct GitHub Releases stable manifests.

## Requirements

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

### Requirement: User-confirmed verified desktop updates
The system SHALL require explicit user confirmation before downloading a desktop update, report download progress, support cancellation, verify the update package signature against the embedded public key, and apply the update upon restart.

#### Scenario: Desktop user confirms download and update succeeds
- **WHEN** a Windows, macOS, or Linux user confirms updating in the update dialog
- **THEN** the system downloads the signed update package with visible progress, verifies its cryptographic signature, and restarts the application into the installed update once unsaved-document checks pass

#### Scenario: Desktop user cancels an active download
- **WHEN** a desktop user cancels while an update package is downloading
- **THEN** the system aborts the active download promptly and returns the dialog to a ready state without applying partial files

#### Scenario: Desktop signature verification fails
- **WHEN** a downloaded desktop update package fails cryptographic signature verification
- **THEN** the system refuses to install it, displays a localized error message, and offers a manual download link to the GitHub Releases page

### Requirement: User-confirmed verified Android APK updates
The system SHALL download Android updates inside the application only after user confirmation, verify the APK SHA-256 digest against the manifest, clean stale cached APKs, and hand off installation to the Android system installer.

#### Scenario: Android user confirms download with install permission granted
- **WHEN** an Android user with package-installation permission confirms updating in the update dialog
- **THEN** the system removes stale cached APKs, streams the APK with progress reporting, verifies its SHA-256 checksum matches the manifest, passes unsaved-document checks, and launches the Android system installer for the verified APK

#### Scenario: Android user lacks unknown-sources installation permission
- **WHEN** an Android user attempts to install a verified downloaded APK while unknown-sources installation permission is not granted
- **THEN** the system prompts the user with clear permission guidance and an action to open the system settings screen for allowing installs from Nibdown, keeping the verified APK ready so returning users can resume installation without re-downloading

#### Scenario: Android APK checksum mismatch blocks installation
- **WHEN** the SHA-256 digest of the downloaded Android APK does not match the digest declared in the update manifest
- **THEN** the system deletes the invalid file, refuses to invoke the system installer, displays a localized error message, and offers a manual download link to GitHub Releases

### Requirement: Unsaved document protection before installation
The system SHALL guard every application restart or installer launch with the existing unsaved-document workflow so in-progress edits cannot be lost silently.

#### Scenario: Auto-save flushes dirty document before update install
- **WHEN** the user initiates update restart or Android installer launch while a persisted writable document has unsaved edits and auto-save is enabled
- **THEN** the system flushes pending edits to disk before restarting or launching the installer, and halts the update handoff if saving fails

#### Scenario: Unsaved confirmation dialog blocks update when auto-save is off
- **WHEN** the user initiates update restart or Android installer launch with unsaved edits and auto-save is disabled (or the document is untitled)
- **THEN** the system presents the unsaved-changes dialog allowing the user to save, discard, or cancel before restarting or launching the installer

### Requirement: Offline resilience and manual download fallback
The system SHALL remain fully usable offline, silence errors from background update checks, and provide a manual GitHub Releases download fallback when manual checks, downloads, or in-place installation fail.

#### Scenario: Background check fails while offline or timed out
- **WHEN** the startup silent update check fails due to being offline, DNS failure, timeout, or server error
- **THEN** the system terminates the check silently without displaying any error toast, modal dialog, or blocking notice

#### Scenario: Manual check or install failure provides fallback action
- **WHEN** a manual update check, download, or unsupported in-place installation (such as non-AppImage Linux packages) fails
- **THEN** the system displays a clear localized error message and provides an action that opens the official GitHub Releases page in the system browser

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

### Requirement: Update security boundary and least-privilege capabilities
The system SHALL perform all update network requests outside the WebView context, preserve the existing frontend Content Security Policy, and isolate desktop-only update and restart privileges from mobile capabilities.

#### Scenario: Frontend CSP remains strict during update operations
- **WHEN** the application checks for or downloads updates on desktop or Android
- **THEN** all network traffic executes in the native backend host without relaxing the frontend Content Security Policy connection rules

#### Scenario: Capabilities stay scoped to target platforms and URLs
- **WHEN** host capability permissions are evaluated on desktop and mobile builds
- **THEN** updater and application-restart privileges are granted only on desktop platforms, and external URL opening is restricted to the official Nibdown GitHub Releases URL prefix
