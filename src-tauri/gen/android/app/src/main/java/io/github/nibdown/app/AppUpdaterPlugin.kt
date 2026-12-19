package io.github.nibdown.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File

/** 调起系统安装器所需的参数载荷 */
@InvokeArg
class InstallApkArgs {
  lateinit var path: String
}

/** Nibdown Android 轻量更新桥接插件：检查未知来源权限、跳转设置与调起 APK 安装器 */
@TauriPlugin
class AppUpdaterPlugin(private val activity: Activity) : Plugin(activity) {
  /** 检查当前应用是否已获得安装未知来源 APK 权限（Android 8 以下默认允许） */
  @Command
  fun canRequestPackageInstalls(invoke: Invoke) {
    val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
      activity.packageManager.canRequestPackageInstalls()
    val result = JSObject()
    result.put("granted", granted)
    invoke.resolve(result)
  }

  /** 跳转至系统「安装未知应用」权限设置页面（Android 8 以下直接返回成功） */
  @Command
  fun openUnknownSourcesSettings(invoke: Invoke) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      invoke.resolve()
      return
    }
    try {
      val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
        data = Uri.parse("package:${activity.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      activity.startActivity(intent)
      invoke.resolve()
    } catch (ex: Exception) {
      invoke.reject(ex.message ?: "无法打开系统安装权限设置")
    }
  }

  /** 通过 FileProvider 授权 URI 并调起 Android 系统 PackageInstaller 安装缓存目录中的 APK */
  @Command
  fun installApk(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(InstallApkArgs::class.java)
      val apkFile = File(args.path).canonicalFile
      val updatesDir = File(activity.cacheDir, "updates").canonicalFile
      if (!apkFile.isFile) {
        invoke.reject("找不到待安装的 APK 文件")
        return
      }
      val inUpdatesDir = apkFile.path.startsWith(updatesDir.path + File.separator)
      if (!inUpdatesDir) {
        invoke.reject("拒绝安装缓存更新目录以外的文件")
        return
      }

      val uri = FileProvider.getUriForFile(
        activity,
        "${activity.packageName}.fileprovider",
        apkFile,
      )
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      activity.startActivity(intent)
      invoke.resolve()
    } catch (ex: Exception) {
      invoke.reject(ex.message ?: "调起系统安装器失败")
    }
  }
}
