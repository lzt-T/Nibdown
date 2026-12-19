# 保留 Tauri Android 更新桥接插件与命令参数，避免 Release R8/ProGuard 优化裁剪
-keep class io.github.nibdown.app.AppUpdaterPlugin {
  public <init>(android.app.Activity);
  @app.tauri.annotation.Command public <methods>;
}

-keep class io.github.nibdown.app.InstallApkArgs {
  <fields>;
  public <init>(...);
}

# 保留 Tauri Android 外部文件打开桥接插件与命令方法，避免 Release R8/ProGuard 优化裁剪
-keep class io.github.nibdown.app.ExternalFilePlugin {
  public <init>(android.app.Activity);
  @app.tauri.annotation.Command public <methods>;
}

# 保留 Tauri Android 系统 UI 安全区与系统栏极性桥接插件，避免 Release R8/ProGuard 优化裁剪
-keep class io.github.nibdown.app.SystemUiPlugin {
  public <init>(android.app.Activity);
  @app.tauri.annotation.Command public <methods>;
}

-keep class io.github.nibdown.app.SystemBarAppearanceArgs {
  <fields>;
  public <init>(...);
}
