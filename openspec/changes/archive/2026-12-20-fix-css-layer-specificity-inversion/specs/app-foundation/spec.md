# Spec Delta

## MODIFIED Requirements

### Requirement: WebView stylesheet compatibility and editor style isolation
The system SHALL keep shell styling compatible with the application's minimum supported platform WebViews and isolated from the embedded Markdown editor's styles.

#### Scenario: Shell styles render on minimum supported WebViews
- **WHEN** Nibdown runs on macOS 11+, Linux WebKitGTK 4.1+, iOS 14+, or Android API 24+ WebViews
- **THEN** shell layout, colors, and soft cool-toned elevation shadows render consistently using `hex` and `rgba` values without relying on unsupported cascade-layer syntax or wide-gamut color functions (such as `oklch()`), and Linux desktops provide legible sans-serif and CJK font fallbacks

#### Scenario: Shell styling coexists cleanly with embedded editor styles
- **WHEN** the user opens a Markdown document in rich-text editing mode
- **THEN** shell base styles and utility rules do not distort editor typography, toolbars, or popovers

#### Scenario: Build-time layer flattening does not re-process pre-flattened editor styles
- **WHEN** the production frontend bundle is compiled
- **THEN** the CSS bundle contains no residual `@layer` declarations, pre-flattened third-party editor styles (such as `zt-react-milkdown/style.css`) are not subjected to a second cascade-layer flattening pass that inflates `:not(#\#)` selector depth, and Nibdown's editor canvas overrides remain effective

#### Scenario: Flattened base resets never outrank editor or utility styles
- **WHEN** the production frontend stylesheet containing Tailwind cascade layers is flattened
- **THEN** base reset (Preflight) selectors and extracted pure custom-property layers emit zero `:not(#\#)` wrappers, cascade precedence preserves `properties < theme < base < components < utilities < unlayered`, total selector specificity depth stays bounded (never exceeding unlayered rules at 3 `:not(#\#)` wrappers), and embedded editor typography, spacing, borders, and canvas overrides remain intact without regressing mobile drawer performance
