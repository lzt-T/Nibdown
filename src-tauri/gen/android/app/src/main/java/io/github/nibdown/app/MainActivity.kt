package io.github.nibdown.app

import android.content.res.Configuration
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  // 主页面导航提交后重放缓存的安全区 CSS 变量，避免冷启动脚本打在 about:blank
  override fun onWebViewHistoryChanged(webView: WebView) {
    super.onWebViewHistoryChanged(webView)
    SystemUiPlugin.replayLatestInsets(webView)
  }

  // 应用回到前台时主动刷新并重放安全区，兼容导航模式切换
  override fun onResume() {
    super.onResume()
    SystemUiPlugin.requestRefresh()
  }

  // 横竖屏或窗口配置变化后刷新挖孔与导航栏安全区
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    SystemUiPlugin.requestRefresh()
  }
}
