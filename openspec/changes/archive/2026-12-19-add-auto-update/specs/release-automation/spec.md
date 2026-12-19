# Spec Delta

## ADDED Requirements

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
- **THEN** the finalization job assembles `latest.json` (covering `windows-x86_64`, `darwin-aarch64`, `darwin-x86_64`, and `linux-x86_64` with asset URLs, `.sig` contents, publication timestamp, and release notes) and `android-latest.json` (containing `version`, `versionCode`, `notes`, `pub_date`, `url`, `sha256`, and `size`) and uploads both to the Draft Release with `--clobber`

#### Scenario: Manifest generator fails on missing required asset or signature
- **WHEN** any expected platform updater package, detached `.sig` file, or Android metadata input is missing during finalization
- **THEN** the finalization job exits with a non-zero status naming the missing artifact rather than uploading an incomplete manifest

#### Scenario: Rerun replaces both manifests idempotently
- **WHEN** the release workflow is rerun for the same Draft Release tag
- **THEN** the parallel desktop build jobs omit per-job updater JSON generation and the finalization job regenerates and overwrites both `latest.json` and `android-latest.json` cleanly
