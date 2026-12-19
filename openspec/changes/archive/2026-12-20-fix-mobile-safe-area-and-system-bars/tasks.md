# Tasks

## 1. Android 原生系统 UI 插件与保留规则

- [x] 1.1 新增 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/SystemUiPlugin.kt`（复刻 `ExternalFilePlugin` 模式），实现 `WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()` 监听、按 `density` `ceil` 换算为 CSS px、`ime()` 可见时底部归零、`:root` 注入 `--nb-native-safe-{top,right,bottom,left}`、`getSafeAreaInsets` 与 `setSystemBarAppearance`（主线程操作 `WindowInsetsControllerCompat`），验证 Kotlin 类结构、包名及命令注解完整无语法问题
- [x] 1.2 在 `src-tauri/gen/android/app/src/main/java/io/github/nibdown/app/MainActivity.kt` 中衔接 `onWebViewHistoryChanged`、`onResume`、`onConfigurationChanged` 重放最新安全区缓存值（不修改 `generated/` 下任何文件），并确认冷启动重放调用路径清晰
- [x] 1.3 在 `src-tauri/gen/android/app/proguard-rules.pro` 追加 `SystemUiPlugin` 构造函数、`@app.tauri.annotation.Command` 方法及参数类的 `-keep` 规则，验证规则覆盖插件及参数类型以防 Release R8 裁剪

## 2. Rust 原生桥接与跨平台命令

- [x] 2.1 新增 `src-tauri/src/system_ui/mod.rs`、`src-tauri/src/system_ui/android.rs`、`src-tauri/src/commands/system_ui.rs`，定义 `SafeAreaInsets` 与 `set_system_bar_theme` / `get_safe_area_insets`（非 Android 端返回 `Ok(())` 与 `None`），并编写 Rust 单元测试验证主题参数解析与跨平台默认返回值
- [x] 2.2 更新 `src-tauri/src/commands/mod.rs` 与 `src-tauri/src/lib.rs`，仅在 `#[cfg(target_os = "android")]` 下注册 `system_ui::android::init_plugin()`，并在 `invoke_handler` 注册两个新命令（保持 `capabilities/default.json` 与 `tauri.conf.json` CSP 不变），运行 `cargo test --manifest-path src-tauri/Cargo.toml` 确认编译与单测通过

## 3. 前端统一安全区 Token 与移动端布局修复

- [x] 3.1 在 `src/styles/theme.css` 定义 `--nb-safe-area-{top,right,bottom,left}: var(--nb-native-safe-{top,right,bottom,left}, env(safe-area-inset-{top,right,bottom,left}, 0px))`，并将 Sonner 底部通知定位切换至 `--nb-safe-area-bottom`，验证桌面端与 iOS 回退语义正确
- [x] 3.2 修改 `src/pages/editor-workspace/index.tsx` 根节点与 `<main>` 改用 `--nb-safe-area-*`，并在 `<main>` 内增加 `relative min-h-0 flex-1 overflow-hidden` 包装层承载 `CachedEditorSlot` 与加载遮罩，确保 `absolute inset-0` 槽位受底部安全区约束且背景无缝衔接 `bg-sheet`
- [ ] 3.3 统一更新 `src/components/MobileDrawer/index.tsx`（含横屏 `pl`）、`src/components/MobileTabSwitcher/index.tsx`（含横屏 `pl`/`pr`）和 `src/components/TopBar/index.tsx`（移动端溢出菜单 `max-h` 扣除顶部与底部安全区），并通过 TypeScript 类型检查与现有组件测试验证无回归

## 4. 前端系统 UI 同步服务与回归测试

- [x] 4.1 新增 `src/services/systemUi/systemUiService.ts`，封装 `setSystemBarTheme` 与 `getSafeAreaInsets`（含 `isTauriRuntime()` 守卫、字段校验与异常静默降级），并新增对应 Vitest 单元测试覆盖 Tauri/非 Tauri 环境及错误降级路径
- [ ] 4.2 在 `src/hooks/useThemeSync.ts` 将 `resolvedTheme` 同步调用 `setSystemBarTheme(resolvedTheme)`，在 `src/hooks/useViewportAvoidance.ts` 移动端启用时挂载后主动调用一次 `getSafeAreaInsets()` 兜底写入 `--nb-native-safe-*`，并补充/运行 Vitest 测试验证主题切换与安全区兜底行为

## 5. 集成构建与真机验收

- [ ] 5.1 执行前端构建、类型检查与全量相关 Vitest 测试，以及 Android 目标编译检查，确认无新增编译或测试错误（不放宽 CSP 或 capabilities）
- [ ] 5.2 在 Android 真机或模拟器上完成验收清单：手势导航与三键导航模式下抽屉底部“界面语言”/底部标签切换面板/溢出菜单/富文本与源码编辑器末行/Toast 均不被遮挡；横屏挖孔左右避让正常；软键盘弹出时底部无双重留白；浅色/深色/跟随系统切换时状态栏与导航栏图标明暗同步正确

## Workflow follow-up

- 实现与真机验收完成后，审阅差异并归档该 OpenSpec 变更以同步主规格。
