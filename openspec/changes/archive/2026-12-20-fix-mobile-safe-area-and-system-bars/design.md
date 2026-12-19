# Design

## Context

- 当前 Android 工程配置为 `compileSdk = 37`、`targetSdk = 37`，`MainActivity.kt` 已调用 `enableEdgeToEdge()`，且项目已维护自研轻量 `@TauriPlugin` 桥接（`AppUpdaterPlugin.kt`、`ExternalFilePlugin.kt`）及 `proguard-rules.pro` 保留规则；`src-tauri/gen/android/.../generated/` 为自动生成目录，不应直接修改。
- 前端已在 `index.html` 声明 `viewport-fit=cover, interactive-widget=resizes-content`，并通过 `useViewportAvoidance.ts` 维护 `--nb-viewport-height` 与 `--nb-keyboard-offset`；但所有安全区消费点直接写死 `env(safe-area-inset-*, 0px)`，且 `EditorWorkspacePage` 中 `CachedEditorSlot` 使用 `absolute inset-0` 直接挂载于 `<main>` 下。
- 变更动机详见 `proposal.md`，外部可观察行为要求详见 `specs/app-foundation/spec.md` 与 `specs/theme-and-i18n/spec.md`。

## Goals / Non-Goals

**Goals:**
- 在保留全面屏沉浸式体验（抽屉遮罩完整覆盖系统栏）的前提下，使 Android 手势导航、三键导航及横屏挖孔均获得精确的 CSS 像素安全区避让。
- 统一全端安全区 CSS 语义 Token，消除 Android/iOS/桌面端行为差异，修复主编辑区缓存槽位绕过 `<main>` 底部 padding 的布局漏洞。
- 保证冷启动、页面导航提交、后台恢复、横竖屏旋转及软键盘（IME）弹收下安全区状态不丢失、不重复叠加。
- 将已解析主题（`light` / `dark`）实时同步至 Android 状态栏与导航栏图标明暗极性。
- 零新增第三方依赖，不修改自动生成文件，不放宽 CSP 与 capabilities。

**Non-Goals:**
- 不引入 `tauri-plugin-edge-to-edge` 等外部社区 crate。
- 不修改 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/generated/` 下的自动生成文件。
- 不调整桌面端与 iOS 端的原生窗口标题栏或状态栏策略。
- 不在本变更中重构与安全区无关的编辑器样式或 `zt-react-milkdown` 内部逻辑。

## Decisions

### 1. 采用方案 A（原生 `WindowInsets` 注入 CSS 变量），而非原生裁剪或纯 CSS 保底
- **决定**：保留 `enableEdgeToEdge()`，在原生层读取 `WindowInsets` 并向 WebView `:root` 注入 `--nb-native-safe-{top,right,bottom,left}`。
- **理由**：与 Nibdown 的全面屏沉浸抽屉遮罩一致，且精准覆盖手势条（约 16–24dp）、三键导航栏（约 48dp）和横屏挖孔。
- **备选方案**：
  - *原生给 WebView 根容器设 padding*：虽省去网页逐处避让，但抽屉遮罩无法覆盖状态栏/导航栏，且需额外同步系统栏背景色防止浅/深主题断层。
  - *纯 CSS `max(env(...), 24px)`*：无法适配三键导航栏（~48dp），也会在无手势条设备上引入冗余留白。
  - *社区 `tauri-plugin-edge-to-edge`*：仓库已具备成熟的自研 `@TauriPlugin` 桥接模板（`ExternalFilePlugin` / `AppUpdaterPlugin`），自研插件体量更小、无外部维护与版本兼容风险。

### 2. CSS 语义 Token 使用 `var(--nb-native-safe-*, env(...))` 而非 `max()`
- **决定**：在 `src/styles/theme.css` 定义：
  ```css
  --nb-safe-area-top: var(--nb-native-safe-top, env(safe-area-inset-top, 0px));
  --nb-safe-area-right: var(--nb-native-safe-right, env(safe-area-inset-right, 0px));
  --nb-safe-area-bottom: var(--nb-native-safe-bottom, env(safe-area-inset-bottom, 0px));
  --nb-safe-area-left: var(--nb-native-safe-left, env(safe-area-inset-left, 0px));
  ```
- **理由**：
  - 当 Android IME 弹出时，原生层将 `--nb-native-safe-bottom` 主动设为 `0px`；若使用 `max(var(--nb-native-safe-bottom), env(safe-area-inset-bottom))`，在某些仍返回非零 `env()` 的 WebView 版本上会无法归零而产生双重留白。
  - 使用 `var(--nb-native-safe-*, env(...))` 时，Android 一旦注入即由原生值完全接管（可精确归零）；iOS 和桌面端未注入该变量，自动零开销回退到 `env(safe-area-inset-*, 0px)`。

### 3. 将安全区注入与系统栏明暗合入单一轻量插件 `SystemUiPlugin`
- **决定**：新增 `SystemUiPlugin.kt`（复刻 `ExternalFilePlugin` 模式），同时承担：
  1. `ViewCompat.setOnApplyWindowInsetsListener` 监听 `systemBars() or displayCutout()`，按 `resources.displayMetrics.density` 做 `ceil(px / density)` 向上取整（防止亚像素缝隙漏出控件或背景抖动），当 `insets.isVisible(WindowInsetsCompat.Type.ime())` 为真时将 `bottom` 置 `0`；
  2. 提供 `@Command getSafeAreaInsets` 返回 `{ top, right, bottom, left }`（CSS px 数值）；
  3. 提供 `@Command setSystemBarAppearance` 接收 `{ isLight: Boolean }`，切回主线程通过 `WindowInsetsControllerCompat(window, decorView)` 同步 `isAppearanceLightStatusBars` 与 `isAppearanceLightNavigationBars`。
- **理由**：两者同属 Android Window/SystemBar 层职责，合并为一个插件可减少 Rust 侧插件注册、句柄管理与 ProGuard 规则数量。
- **跨平台边界**：`src-tauri/src/system_ui/mod.rs` 定义统一的 `SafeAreaInsets` 结构体与 `set_system_bar_theme` / `get_safe_area_insets` 函数，仅 `#[cfg(target_os = "android")]` 走 `android.rs` 调用插件；非 Android 端返回 `Ok(())` 与 `None`（由前端保持 `env()` 回退）。
- **权限与安全**：走普通 Tauri command，复用现有 IPC 通道，无需改动 `capabilities/default.json` 或 CSP。

### 4. 冷启动与生命周期的三重防丢保障（不改 `generated/` 代码）
- **决定**：
  1. 在 `MainActivity.kt` 中缓存最新计算出的安全区并持有 `SystemUiPlugin`（或通过静态/单例辅助方法与 `onWebViewHistoryChanged` 协同）：`RustWebViewClient.doUpdateVisitedHistory` 每次主页面 commit 都会回调 `WryActivity.onWebViewHistoryChanged(webView)`，在 `MainActivity` 覆写该方法并结合 `onResume`、`onConfigurationChanged` 重放最新 `--nb-native-safe-*` 变量；
  2. `SystemUiPlugin.load(webView)` 立即挂载 `WindowInsets` 监听并主动调用 `ViewCompat.requestApplyInsets(webView)`，若值已就绪立即注入；
  3. 前端 `useViewportAvoidance.ts` 在移动端启用时挂载后主动调用一次 `getSafeAreaInsets()` 兜底写入 `:root`（仅在返回非空对象时覆盖）。
- **理由**：彻底消除 `onApplyWindowInsets` 早于文档 commit 执行导致脚本打在 `about:blank` 上的冷启动竞态，同时覆盖开发期 reload、后台恢复与横竖屏切换。

### 5. 修复主编辑区 `CachedEditorSlot` 绕过安全区 padding 的布局缺陷
- **决定**：在 `src/pages/editor-workspace/index.tsx` 的 `<main>` 保留 `isMobile && 'pb-[var(--nb-safe-area-bottom)]'` 与 `bg-sheet`，在其内部新增一层 `<div className="relative min-h-0 flex-1 overflow-hidden">` 包裹 `cachedTabs.map(...)` 与加载遮罩 `Loader2`。
- **理由**：`CachedEditorSlot` 的 `absolute inset-0` 会相对于最近定位祖先的 **padding-box** 铺满；引入内层 `relative flex-1` 容器后，`CachedEditorSlot` 被严格约束在 `<main>` 的 content-box 内，底部安全区既真正生效，又保持 `bg-sheet` 与编辑器纸面无缝衔接。

### 6. 全量对齐移动端安全区消费点
- `EditorWorkspacePage` 根节点：`pt-[var(--nb-safe-area-top)] pr-[var(--nb-safe-area-right)] pl-[var(--nb-safe-area-left)]`。
- `MobileDrawer`：`pt-[var(--nb-safe-area-top)] pb-[var(--nb-safe-area-bottom)] pl-[var(--nb-safe-area-left)]`（补齐横屏左侧挖孔/手势区避让）。
- `MobileTabSwitcher`：`pb-[var(--nb-safe-area-bottom)] pl-[var(--nb-safe-area-left)] pr-[var(--nb-safe-area-right)]`（补齐横屏左右安全区）。
- `TopBar` 移动端溢出菜单：`max-h-[calc(var(--nb-viewport-height,100dvh)-64px-var(--nb-safe-area-top)-var(--nb-safe-area-bottom))]`。
- `theme.css` 的 Sonner 底部定位：`bottom: calc(20px + var(--nb-safe-area-bottom) + var(--nb-keyboard-offset, 0px)) !important;`。

### 7. 系统栏图标极性同步时机与线程模型
- **决定**：`useThemeSync.ts` 在设置 `document.documentElement.dataset.theme = resolvedTheme` 时同步调用 `void setSystemBarTheme(resolvedTheme)`（内部自带 `isTauriRuntime()` 守卫与 `catch` 静默忽略）。
- **Android 原生**：`setSystemBarAppearance` 内部使用 `activity.runOnUiThread { ... }` 操作 `WindowInsetsControllerCompat`，避免后台线程触发 View 线程异常；同步处理 `isAppearanceLightStatusBars = isLight` 与 `isAppearanceLightNavigationBars = isLight`。
- **默认主题兜底**：`MainActivity.onCreate` 在 `enableEdgeToEdge()` 后沿用系统当前昼夜模式默认极性，待前端偏好恢复后立即由 `useThemeSync` 精确覆盖（避免首帧白字浅底长期驻留）。

## Risks / Trade-offs

- **[Risk] 部分 Android 厂商 ROM 或旧版 WebView（API 24–29）在三键导航或分屏下 `WindowInsets` 回调行为差异** → 使用 `WindowInsetsCompat`（AndroidX 统一兼容层）而非裸平台 API，并以 `getSafeAreaInsets` 主动拉取与 `onResume` / `onConfigurationChanged` 重放作为双保险。
- **[Risk] Android 软键盘弹出动画期间 `ime()` 可见性与 `visualViewport` 变化可能存在 1–2 帧错位** → 在 `WindowInsets` 监听内直接判定 `insets.isVisible(WindowInsetsCompat.Type.ime())`，每次 insets 变化立即重推 `--nb-native-safe-bottom`，避免额外延迟定时器引入抖动。
- **[Risk] `density` 浮点除法产生 `0.x px` 误差导致底部 1px 露出** → 统一采用 `ceil(px / density)` 向上取整为整数 CSS px，消除亚像素误差与高频小数重排。
- **[Risk] Release 构建 R8/ProGuard 裁剪 `SystemUiPlugin` 或参数类导致反射调用失败** → 在 `src-tauri/gen/android/app/proguard-rules.pro` 显式 `-keep` 插件类构造函数、`@app.tauri.annotation.Command` 方法及参数类字段/构造函数。
- **[Risk] 桌面/iOS 端调用新增命令报未注册或异常** → Rust `lib.rs` 在所有平台注册 `set_system_bar_theme` 与 `get_safe_area_insets`（非 Android 返回安全默认值），前端 `systemUiService.ts` 保留 `isTauriRuntime()` 守卫与 `try/catch` 静默降级。
- **[Trade-off] 首次启动在 WebView 完成 JS 执行前若应用主题与系统主题相反，状态栏图标可能短暂闪烁一次** → 属于纯前端持久化偏好架构的固有特性；因偏好在启动早期即恢复并同步，闪烁窗口极短，无需为读取前端 `localStorage` 额外引入原生持久化副本。
