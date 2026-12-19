# Proposal

## Why

在 Android 真机（`targetSdk = 37`，Android 15+ 强制 Edge-to-Edge，且 `MainActivity.kt` 已调用 `enableEdgeToEdge()`）上，Nibdown 的移动端底部安全区与系统栏明暗极性存在三处实际缺陷：

1. **Android 原生未桥接 `WindowInsets`，底部安全区退化为 `0px`**：Android WebView 的 `env(safe-area-inset-bottom)` 通常仅映射 `DisplayCutout` 而不映射系统底部手势条或经典三键导航栏（`navigationBars`）。因此抽屉底部“界面语言”等控件紧贴手势条，在三键导航机型上会被直接遮挡无法点击，底部标签切换面板与 Toast 同样无法获得底部导航栏高度避让。
2. **主编辑区 `CachedEditorSlot` 绕过了父级安全区 padding**：`src/pages/editor-workspace/index.tsx` 中 `<main>` 上的底部安全区 padding 作用于 content-box，而内部 `CachedEditorSlot` 使用 `absolute inset-0`（相对 padding-box 定位），导致富文本与源码编辑器的底部安全区实际失效。
3. **系统状态栏与导航栏图标明暗未随应用主题同步**：`enableEdgeToEdge()` 下未根据已解析主题更新 `isAppearanceLightStatusBars` / `isAppearanceLightNavigationBars`，浅色主题时顶部时间、信号、电量等图标呈白色叠在 `#EEF2F7` 浅灰底上难以辨认。

需要采用全面屏沉浸式方案（方案 A），在不引入新第三方 Rust 依赖、不放宽安全边界的前提下，打通 Android 原生 `WindowInsets` 注入与系统栏明暗同步链路，并修复前端安全区消费点与编辑区定位漏洞。

## What Changes

- **Android 原生轻量系统 UI 插件（`SystemUiPlugin.kt`）**：复刻现有 `ExternalFilePlugin` / `AppUpdaterPlugin` 桥接模式，新增 `io.github.nibdown.app.SystemUiPlugin`：
  - 通过 `ViewCompat.setOnApplyWindowInsetsListener` 监听 `WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()`，按 `resources.displayMetrics.density` 转换为 CSS 像素（向上取整），并在 `insets.isVisible(WindowInsetsCompat.Type.ime())` 为真时将底部安全区置为 `0`，避免与软键盘高度重复叠加。
  - 将结果注入 `:root` 自定义属性 `--nb-native-safe-{top,right,bottom,left}`，并在 `onWebViewHistoryChanged`、`onResume`、`onConfigurationChanged` 重放缓存值，规避冷启动 `about:blank` 时序竞态。
  - 暴露 `@Command setSystemBarAppearance`（通过 `WindowInsetsControllerCompat` 同步 `isAppearanceLightStatusBars` 与 `isAppearanceLightNavigationBars`）和 `@Command getSafeAreaInsets`（供前端挂载/热重载时主动兜底拉取）。
  - 在 `src-tauri/gen/android/app/proguard-rules.pro` 补充保留规则，防止 Release 构建 R8/ProGuard 裁剪插件与参数类。
- **Rust 原生桥接与跨平台命令**：新增 `src-tauri/src/system_ui/`（`mod.rs` + `android.rs`）与 `src-tauri/src/commands/system_ui.rs`，在 `src-tauri/src/lib.rs` 中仅 Android 注册插件，注册 `set_system_bar_theme` 与 `get_safe_area_insets` 命令；桌面端与 iOS 端安全空实现，不放宽 `capabilities/default.json` 或 CSP。
- **前端统一安全区语义 Token 与布局修复**：
  - 在 `src/styles/theme.css` 定义 `--nb-safe-area-{top,right,bottom,left}: var(--nb-native-safe-{top,right,bottom,left}, env(safe-area-inset-{top,right,bottom,left}, 0px))`，Android 走原生精确值，iOS 自动回退原生 `env()`，桌面端为 `0px`；同步更新 Sonner 底部通知定位。
  - 在 `src/pages/editor-workspace/index.tsx` 改用 `--nb-safe-area-*`，并在 `<main>` 内增加 `relative min-h-0 flex-1` 包装层承载 `CachedEditorSlot` 与加载遮罩，使底部安全区对富文本与源码编辑器真正生效且背景保持 `bg-sheet` 无缝衔接。
  - 在 `src/components/MobileDrawer/index.tsx`、`src/components/MobileTabSwitcher/index.tsx`、`src/components/TopBar/index.tsx` 统一改用 `--nb-safe-area-*`（补齐横屏左右安全区与移动端溢出菜单 `max-h` 安全区扣除）。
- **前端系统 UI 同步服务与回归测试**：
  - 新增 `src/services/systemUi/systemUiService.ts`（含 `isTauriRuntime()` 守卫与失败静默降级）。
  - 在 `src/hooks/useThemeSync.ts` 将 `resolvedTheme` 同步调用 `setSystemBarTheme(resolvedTheme)`。
  - 在 `src/hooks/useViewportAvoidance.ts`（移动端启用时）挂载后主动拉取一次安全区兜底。
  - 补充前端 Vitest 单元测试与 Rust 单元测试覆盖新模块与安全降级行为。

## Capabilities

### New Capabilities
- （无）

### Modified Capabilities
- `app-foundation`: 细化移动端安全区在 Android Edge-to-Edge（手势导航、三键导航、横屏挖孔）与 iOS 上均须可靠避让（含主编辑区缓存槽位、抽屉、底部切换面板、溢出菜单与 Toast），明确 Android 软键盘（IME）弹出时底部安全区归零不重复叠加，并新增 Android 原生系统 UI 桥接与 Release ProGuard 保留要求。
- `theme-and-i18n`: 在主题同步需求中补充 Android 系统状态栏与导航栏图标明暗极性随已解析主题（`light` / `dark`）同步的要求，以及非 Android / 非 Tauri 宿主静默降级行为。

## Impact

- **Android 原生**：新增 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/SystemUiPlugin.kt`；修改 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/MainActivity.kt`、`src-tauri/gen/android/app/proguard-rules.pro`。
- **Rust 后端**：新增 `src-tauri/src/system_ui/mod.rs`、`src-tauri/src/system_ui/android.rs`、`src-tauri/src/commands/system_ui.rs`；修改 `src-tauri/src/commands/mod.rs`、`src-tauri/src/lib.rs`。
- **前端代码**：新增 `src/services/systemUi/systemUiService.ts` 与测试；修改 `src/styles/theme.css`、`src/pages/editor-workspace/index.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/MobileTabSwitcher/index.tsx`、`src/components/TopBar/index.tsx`、`src/hooks/useThemeSync.ts`、`src/hooks/useViewportAvoidance.ts`。
- **依赖与安全边界**：无新增外部依赖（复用 AndroidX `WindowInsetsCompat` / `WindowInsetsControllerCompat` 与既有 Tauri 插件机制）；`src-tauri/capabilities/default.json` 与 `tauri.conf.json` 中的 CSP 保持不变。
