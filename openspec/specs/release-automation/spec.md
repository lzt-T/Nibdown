# release-automation Specification

## Purpose

Automates tag-triggered multi-platform release packaging, version consistency checks, Android release APK signing and verification, and automated GitHub Release publishing for Nibdown.

## Requirements

### Requirement: Tag-triggered multi-platform release workflow
The system SHALL trigger automated release packaging when a semantic version tag matching `v*.*.*` (including prerelease tags) is pushed, and SHALL allow manual re-execution for an existing tag.

#### Scenario: Semantic version tag triggers all release targets
- **WHEN** a tag matching `v*.*.*` is pushed to the repository
- **THEN** the release workflow builds Windows `x64` installers (`.exe` and `.msi`), macOS `aarch64` and `x86_64` `.dmg` images, Linux `x64` packages (`.AppImage`, `.deb`, and `.rpm`), and a signed Android universal release `.apk` in parallel

#### Scenario: Manual dispatch reruns packaging for a specified tag
- **WHEN** a maintainer triggers the release workflow manually with a valid `v*.*.*` tag input
- **THEN** the workflow resolves the target tag, checks out that tag reference, and executes the same validation and multi-platform packaging pipeline

### Requirement: Release version consistency validation
The system SHALL require the release tag version (without leading `v`) to match the versions declared in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` before packaging starts.

#### Scenario: Version mismatch fails fast before builds
- **WHEN** the release tag version differs from any of the three project manifest files
- **THEN** the preparation job exits with a non-zero status, reports the mismatched values, and skips all platform build jobs

#### Scenario: Version helper checks and synchronizes all manifests
- **WHEN** a maintainer runs the version helper to validate a tag or update the release version
- **THEN** check mode exits zero only when all three files match the tag version, and update mode writes the new version to all three files without modifying dependency version constraints in `src-tauri/Cargo.toml`

### Requirement: Android release signing and verification
The system SHALL sign the Android universal release APK using release keystore credentials injected from CI secrets, verify the signature before upload, and preserve local builds when signing variables are absent.

#### Scenario: Missing Android signing secret fails fast
- **WHEN** any required Android signing secret (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, or `ANDROID_KEY_PASSWORD`) is unset during a release run
- **THEN** the preparation job fails immediately with a clear error listing the missing secret names and does not produce an unsigned APK

#### Scenario: Signed universal APK is verified and temporary keystore is removed
- **WHEN** the Android release build completes with valid signing secrets
- **THEN** the workflow verifies the generated universal APK signature with `apksigner verify` before uploading and removes the decoded keystore file from the runner even if a step fails

#### Scenario: Local unsigned or debug builds remain unaffected
- **WHEN** Gradle runs locally without Android release signing environment variables configured
- **THEN** project configuration completes without error and debug builds continue to succeed using default debug signing

### Requirement: Automated GitHub Release publishing and idempotent reruns
The system SHALL stage all built artifacts and updater manifests in a single Draft GitHub Release per tag with auto-generated release notes and non-colliding filenames, and SHALL automatically publish the release only after all platform builds and updater manifest uploads succeed.

#### Scenario: First release run creates a staging Draft Release
- **WHEN** no release exists yet for the validated tag
- **THEN** the preparation job creates a Draft GitHub Release with auto-generated notes, sets the prerelease flag when the tag contains `-`, and passes the release identifier and prerelease flag to downstream jobs

#### Scenario: Successful finalization publishes the release automatically
- **WHEN** all desktop builds, the Android build, and both updater manifest uploads succeed
- **THEN** the finalization job publishes the staged Draft Release (`--draft=false`), marking stable tags with `--latest` and prerelease tags with `--prerelease`

#### Scenario: Rerun reuses the existing Draft Release and replaces matching assets
- **WHEN** the release workflow is rerun for a tag that already has an unpublished Draft Release
- **THEN** the workflow reuses that Draft Release and overwrites matching artifact assets rather than creating duplicate releases or failing on filename conflicts

#### Scenario: Rerun refuses to overwrite an already published release
- **WHEN** the release workflow is rerun for a tag whose GitHub Release is already published
- **THEN** the preparation job exits with a non-zero status and refuses to overwrite the published release

#### Scenario: Architecture-distinct artifact filenames prevent collisions
- **WHEN** Windows, macOS, Linux, and Android jobs upload release assets to the same Draft Release
- **THEN** every uploaded artifact carries a unique platform and architecture identifier so macOS `aarch64` and `x86_64` `.dmg` files and other platform bundles never overwrite each other

### Requirement: Desktop updater artifact signing and secret validation
The system SHALL generate signed desktop updater artifacts during release builds using CI-injected signing secrets, fail fast in preparation when the signing key is missing, and keep local builds without signing secrets working.

#### Scenario: Missing desktop updater signing key fails fast
- **WHEN** `TAURI_SIGNING_PRIVATE_KEY` is unset during a release workflow run
- **THEN** the preparation job exits with a non-zero status listing the missing secret name and skips all platform build jobs

#### Scenario: CI builds signed updater artifacts without breaking local builds
- **WHEN** the desktop release matrix runs with a valid signing key and updater overlay configuration
- **THEN** each target builds and uploads its signed updater package and detached `.sig` signature file to the Draft Release without requiring `createUpdaterArtifacts` to be enabled in the base local configuration

#### Scenario: Local desktop builds remain unaffected without signing secrets
- **WHEN** a developer builds Nibdown locally without updater signing environment variables
- **THEN** the build completes normally using the base configuration without failing on missing updater signing keys

### Requirement: Deterministic updater manifest generation
The system SHALL generate and upload `latest.json` for desktop platforms and `android-latest.json` for Android in a single post-build finalization job after all platform builds succeed, preventing concurrent manifest write races.

#### Scenario: Finalization job publishes desktop and Android manifests atomically
- **WHEN** all desktop matrix builds and the Android release build succeed for a release tag
- **THEN** the finalization job assembles `latest.json` (covering `windows-x86_64`, `darwin-aarch64`, `darwin-x86_64`, and `linux-x86_64` with asset URLs, `.sig` contents, publication timestamp, and release notes) and `android-latest.json` (containing `version`, `versionCode`, `notes`, `pub_date`, `url`, `sha256`, and `size`), uploads both to the Draft Release with `--clobber`, and only then publishes the release automatically

#### Scenario: Manifest generator fails on missing required asset or signature
- **WHEN** any expected platform updater package, detached `.sig` file, or Android metadata input is missing during finalization
- **THEN** the finalization job exits with a non-zero status naming the missing artifact rather than uploading an incomplete manifest or publishing an incomplete release

#### Scenario: Rerun replaces both manifests idempotently
- **WHEN** the release workflow is rerun for the same Draft Release tag
- **THEN** the parallel desktop build jobs omit per-job updater JSON generation and the finalization job regenerates and overwrites both `latest.json` and `android-latest.json` cleanly
