# 保留 Tauri Android 更新桥接插件与命令参数，避免 Release R8/ProGuard 优化裁剪
-keep class io.github.nibdown.app.AppUpdaterPlugin {
  public <init>(android.app.Activity);
  @app.tauri.annotation.Command public <methods>;
}

-keep class io.github.nibdown.app.InstallApkArgs {
  <fields>;
  public <init>(...);
}
