# Spec Delta

## ADDED Requirements

### Requirement: Android external Markdown intent integration
The system SHALL declare WeChat-compatible Android View and Share intent filters for Markdown and text documents without wildcard MIME noise, stage incoming content URIs immediately, clean up staged data after consumption, and preserve existing security boundaries.

#### Scenario: Android manifest declares WeChat-compatible Markdown intent filters without wildcard noise
- **WHEN** the Android application package is inspected or queried by the Android system resolver
- **THEN** the main activity accepts `ACTION_VIEW` (for `content` and `file` schemes) and `ACTION_SEND` (without URI scheme restrictions) for `text/markdown`, `text/x-markdown`, `text/plain`, and `application/octet-stream`, and does not declare a catch-all `*/*` MIME filter

#### Scenario: External content URI is staged immediately and cleaned up without relaxing security boundaries
- **WHEN** the Android app receives an external document intent during cold launch or warm resume
- **THEN** the native layer immediately reads, validates, and stages accepted content into app-private cache storage while the temporary URI grant is active, removes the staged file after consumption, keeps the frontend Content Security Policy unchanged, and retains ProGuard/R8 rules preventing release stripping of the native bridge plugin
