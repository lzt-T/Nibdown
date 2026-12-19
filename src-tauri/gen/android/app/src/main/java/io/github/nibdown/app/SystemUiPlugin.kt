package io.github.nibdown.app

import android.app.Activity
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import kotlin.math.ceil

/** 同步系统状态栏与导航栏图标明暗极性所需的参数载荷 */
@InvokeArg
class SystemBarAppearanceArgs {
  var isLight: Boolean = true
}

/** 转换为 CSS 像素并向上取整后的四向安全区数值 */
data class CssSafeAreaInsets(
  val top: Int = 0,
  val right: Int = 0,
  val bottom: Int = 0,
  val left: Int = 0,
)

/** Nibdown Android 系统 UI 桥接插件：安全区 WindowInsets 注入与系统栏明暗同步 */
@TauriPlugin
class SystemUiPlugin(private val activity: Activity) : Plugin(activity) {
  companion object {
    private val lock = Any()

    @Volatile
    private var activePlugin: SystemUiPlugin? = null

    @Volatile
    private var attachedWebView: WebView? = null

    @Volatile
    private var latestInsets: CssSafeAreaInsets = CssSafeAreaInsets()

    /** 重放最新缓存的安全区变量至 WebView `:root`，防止冷启动 `about:blank` 时序丢帧 */
    fun replayLatestInsets(webView: WebView? = null) {
      val target = webView ?: attachedWebView ?: return
      val plugin = activePlugin
      target.post {
        if (plugin != null) {
          ViewCompat.getRootWindowInsets(target)?.let { insets ->
            plugin.updateInsets(insets, target)
            return@post
          }
        }
        val snapshot = synchronized(lock) { latestInsets }
        injectInsetsScript(target, snapshot)
      }
    }

    /** 主动请求重新分发 WindowInsets 并重放安全区变量（用于前后台切换与横竖屏旋转） */
    fun requestRefresh() {
      val target = attachedWebView ?: return
      target.post {
        ViewCompat.requestApplyInsets(target)
        replayLatestInsets(target)
      }
    }

    /** 将 CSS px 安全区值写入文档根元素自定义属性 */
    private fun injectInsetsScript(webView: WebView, insets: CssSafeAreaInsets) {
      val script = buildString {
        append("(function(){var el=document.documentElement;")
        append("if(!el||!el.style)return;")
        append("el.style.setProperty('--nb-native-safe-top','${insets.top}px');")
        append("el.style.setProperty('--nb-native-safe-right','${insets.right}px');")
        append("el.style.setProperty('--nb-native-safe-bottom','${insets.bottom}px');")
        append("el.style.setProperty('--nb-native-safe-left','${insets.left}px');")
        append("})();")
      }
      webView.evaluateJavascript(script, null)
    }

    /** 将物理像素按屏幕密度换算为整数 CSS px（向上取整避免亚像素缝隙） */
    private fun toCssPx(px: Int, density: Float): Int {
      if (px <= 0) return 0
      return ceil(px.toDouble() / density.toDouble()).toInt()
    }
  }

  /** WebView 就绪时挂载 WindowInsets 监听并主动拉取一次当前安全区 */
  override fun load(webView: WebView) {
    super.load(webView)
    synchronized(lock) {
      activePlugin = this
      attachedWebView = webView
    }
    webView.post {
      ViewCompat.setOnApplyWindowInsetsListener(webView) { target, windowInsets ->
        updateInsets(windowInsets, target as? WebView ?: webView)
        // 原样返回 insets，确保子视图与 WebView 内部行为不被截断
        windowInsets
      }
      ViewCompat.getRootWindowInsets(webView)?.let { current ->
        updateInsets(current, webView)
      }
      ViewCompat.requestApplyInsets(webView)
    }
  }

  /** 返回最新安全区 CSS 像素值供前端挂载兜底拉取 */
  @Command
  fun getSafeAreaInsets(invoke: Invoke) {
    val target = attachedWebView
    if (target != null) {
      activity.runOnUiThread {
        ViewCompat.getRootWindowInsets(target)?.let { current ->
          updateInsets(current, target)
        }
        resolveInsetsSnapshot(invoke)
      }
      return
    }
    resolveInsetsSnapshot(invoke)
  }

  /** 在主线程切换状态栏与导航栏图标明暗极性 */
  @Command
  fun setSystemBarAppearance(invoke: Invoke) {
    val args = try {
      invoke.parseArgs(SystemBarAppearanceArgs::class.java)
    } catch (ex: Exception) {
      invoke.reject(ex.message ?: "解析系统栏外观参数失败")
      return
    }
    activity.runOnUiThread {
      try {
        val window = activity.window
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = args.isLight
        controller.isAppearanceLightNavigationBars = args.isLight
        invoke.resolve()
      } catch (ex: Exception) {
        invoke.reject(ex.message ?: "设置系统栏图标明暗失败")
      }
    }
  }

  /** 计算系统栏与挖孔安全区并在 IME 可见时将底部安全区归零，避免与软键盘重复叠加 */
  private fun updateInsets(windowInsets: WindowInsetsCompat, webView: WebView) {
    val bars = windowInsets.getInsets(
      WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
    )
    val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
    val density = activity.resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
    val computed = CssSafeAreaInsets(
      top = toCssPx(bars.top, density),
      right = toCssPx(bars.right, density),
      bottom = if (imeVisible) 0 else toCssPx(bars.bottom, density),
      left = toCssPx(bars.left, density),
    )
    synchronized(lock) {
      latestInsets = computed
    }
    injectInsetsScript(webView, computed)
  }

  /** 将缓存的安全区快照序列化返回给调用方 */
  private fun resolveInsetsSnapshot(invoke: Invoke) {
    val snapshot = synchronized(lock) { latestInsets }
    val result = JSObject()
    result.put("top", snapshot.top)
    result.put("right", snapshot.right)
    result.put("bottom", snapshot.bottom)
    result.put("left", snapshot.left)
    invoke.resolve(result)
  }
}
