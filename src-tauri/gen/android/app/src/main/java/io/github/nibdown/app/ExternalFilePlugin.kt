package io.github.nibdown.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.util.UUID

/** 暂存在应用私有缓存目录中等待 Rust 消费的外部打开结果或结构化错误 */
private data class PendingExternalFile(
  val stagedPath: String? = null,
  val suggestedName: String? = null,
  val errorCode: String? = null,
  val errorMessage: String? = null,
)

/** Nibdown Android 外部文件打开桥接插件：即时读取/校验 content:// 或 file:// URI 并暂存 */
@TauriPlugin
class ExternalFilePlugin(private val activity: Activity) : Plugin(activity) {
  companion object {
    /** 外部导入文档允许的最大体积（10 MB） */
    private const val MAX_EXTERNAL_FILE_BYTES = 10 * 1024 * 1024

    /** 缓存目录下用于暂存外部文件的子目录名称 */
    private const val INCOMING_DIR_NAME = "incoming"

    /** 过期暂存文件清理阈值（24 小时） */
    private const val STALE_FILE_AGE_MS = 24L * 60L * 60L * 1000L

    /** 标记当前 Intent 已被消费，防止配置变更重复导入 */
    private const val EXTRA_CONSUMED = "io.github.nibdown.app.EXTERNAL_FILE_CONSUMED"

    /** 热启动收到新外部文件后向 WebView 派发的自定义事件名 */
    private const val FRONTEND_EVENT_NAME = "nibdown-external-file-received"

    private const val ERROR_UNSUPPORTED = "UNSUPPORTED_EXTERNAL_FILE"
    private const val ERROR_TOO_LARGE = "EXTERNAL_FILE_TOO_LARGE"
    private const val ERROR_READ_FAILED = "EXTERNAL_FILE_READ_FAILED"

    /** 允许直接接收的文件扩展名（小写） */
    private val ALLOWED_EXTENSIONS = setOf("md", "markdown", "txt")

    /** 无扩展名时允许放行的纯文本/Markdown MIME 类型 */
    private val TEXT_MIME_TYPES = setOf("text/markdown", "text/x-markdown", "text/plain")
  }

  private val lock = Any()
  private var attachedWebView: WebView? = null
  private var pendingPayload: PendingExternalFile? = null

  /** WebView 就绪时清理过期暂存文件并处理冷启动 Intent */
  override fun load(webView: WebView) {
    super.load(webView)
    synchronized(lock) {
      attachedWebView = webView
    }
    cleanupStaleIncomingFiles()
    handleIncomingIntent(activity.intent, notifyWebView = false)
  }

  /** singleTask 模式下接收热启动 Intent 并通知前端消费 */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    handleIncomingIntent(intent, notifyWebView = true)
  }

  /** 取出并清空当前待消费的外部文件载荷（take-once） */
  @Command
  fun consumePending(invoke: Invoke) {
    val payload = synchronized(lock) {
      val current = pendingPayload
      pendingPayload = null
      current
    }
    val result = JSObject()
    if (payload == null) {
      result.put("hasPending", false)
      invoke.resolve(result)
      return
    }
    result.put("hasPending", true)
    payload.stagedPath?.let { result.put("stagedPath", it) }
    payload.suggestedName?.let { result.put("suggestedName", it) }
    payload.errorCode?.let { result.put("errorCode", it) }
    payload.errorMessage?.let { result.put("errorMessage", it) }
    invoke.resolve(result)
  }

  /** 解析外部 VIEW / SEND Intent，立即读取并校验内容后写入私有缓存目录 */
  private fun handleIncomingIntent(intent: Intent?, notifyWebView: Boolean) {
    if (intent == null || intent.getBooleanExtra(EXTRA_CONSUMED, false)) {
      return
    }

    val uri = when (intent.action) {
      Intent.ACTION_VIEW -> intent.data
      Intent.ACTION_SEND -> extractSendStreamUri(intent)
      else -> return
    }

    intent.putExtra(EXTRA_CONSUMED, true)
    if (uri == null) {
      // 忽略不含文件流的纯文本分享，避免误弹出错误提示
      return
    }

    val nextPayload = stageIncomingUri(uri, intent.type)
    val webViewToNotify = synchronized(lock) {
      pendingPayload?.stagedPath?.let { oldPath ->
        deleteQuietly(File(oldPath))
      }
      pendingPayload = nextPayload
      if (notifyWebView) attachedWebView else null
    }

    webViewToNotify?.post {
      webViewToNotify.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('$FRONTEND_EVENT_NAME'));",
        null,
      )
    }
  }

  /** 兼容 Android 13+ 新旧 API 提取 ACTION_SEND 中的 EXTRA_STREAM URI */
  private fun extractSendStreamUri(intent: Intent): Uri? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(Intent.EXTRA_STREAM)
    }
  }

  /** 读取、校验并将外部 URI 的 UTF-8 文本暂存至 <cacheDir>/incoming/ */
  private fun stageIncomingUri(uri: Uri, intentMime: String?): PendingExternalFile {
    val displayName = resolveDisplayName(uri)
    val normalizedMime = resolveNormalizedMime(uri, intentMime)
    val extension = extractExtension(displayName)

    if (extension != null) {
      if (extension !in ALLOWED_EXTENSIONS) {
        return PendingExternalFile(
          errorCode = ERROR_UNSUPPORTED,
          errorMessage = "不支持的文件扩展名: .$extension",
        )
      }
    } else if (normalizedMime !in TEXT_MIME_TYPES) {
      return PendingExternalFile(
        errorCode = ERROR_UNSUPPORTED,
        errorMessage = "不支持的外部文件类型",
      )
    }

    val bytes = try {
      readUriBytesWithLimit(uri)
    } catch (ex: FileTooLargeException) {
      return PendingExternalFile(
        errorCode = ERROR_TOO_LARGE,
        errorMessage = "外部文件超过 10 MB 大小上限",
      )
    } catch (ex: SecurityException) {
      return PendingExternalFile(
        errorCode = ERROR_READ_FAILED,
        errorMessage = ex.message ?: "没有权限读取外部文件",
      )
    } catch (ex: IOException) {
      return PendingExternalFile(
        errorCode = ERROR_READ_FAILED,
        errorMessage = ex.message ?: "读取外部文件失败",
      )
    } catch (ex: Exception) {
      return PendingExternalFile(
        errorCode = ERROR_READ_FAILED,
        errorMessage = ex.message ?: "读取外部文件失败",
      )
    }

    val decodedText = try {
      decodeStrictUtf8(bytes).removePrefix("\uFEFF")
    } catch (ex: CharacterCodingException) {
      return PendingExternalFile(
        errorCode = ERROR_UNSUPPORTED,
        errorMessage = "外部文件不是有效的 UTF-8 文本",
      )
    }

    val incomingDir = File(activity.cacheDir, INCOMING_DIR_NAME)
    if (!incomingDir.exists() && !incomingDir.mkdirs()) {
      return PendingExternalFile(
        errorCode = ERROR_READ_FAILED,
        errorMessage = "无法创建外部文件暂存目录",
      )
    }

    val stagedFile = File(incomingDir, "${UUID.randomUUID()}.md")
    return try {
      stagedFile.writeText(decodedText, Charsets.UTF_8)
      val suggestedName = displayName?.takeIf { it.isNotBlank() } ?: "imported.md"
      PendingExternalFile(
        stagedPath = stagedFile.absolutePath,
        suggestedName = suggestedName,
      )
    } catch (ex: IOException) {
      deleteQuietly(stagedFile)
      PendingExternalFile(
        errorCode = ERROR_READ_FAILED,
        errorMessage = ex.message ?: "写入外部文件暂存副本失败",
      )
    }
  }

  /** 优先通过 OpenableColumns.DISPLAY_NAME 查询真实文件名，缺失时回退 URI 最后路径段 */
  private fun resolveDisplayName(uri: Uri): String? {
    try {
      activity.contentResolver.query(
        uri,
        arrayOf(OpenableColumns.DISPLAY_NAME),
        null,
        null,
        null,
      )?.use { cursor ->
        if (cursor.moveToFirst()) {
          val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (index >= 0) {
            val raw = cursor.getString(index)?.trim()
            if (!raw.isNullOrEmpty()) {
              return raw
            }
          }
        }
      }
    } catch (_: Exception) {
      // 个别 Provider 不支持查询显示名，回退到路径段解析
    }

    val segment = uri.lastPathSegment?.substringAfterLast('/')?.trim()
    return segment?.takeIf { it.isNotEmpty() }
  }

  /** 结合 ContentResolver 与 Intent 归一化主 MIME 类型（去除 charset 等参数） */
  private fun resolveNormalizedMime(uri: Uri, intentMime: String?): String? {
    val resolved = try {
      activity.contentResolver.getType(uri)
    } catch (_: Exception) {
      null
    }
    val raw = listOfNotNull(resolved, intentMime)
      .map { it.substringBefore(';').trim().lowercase() }
      .firstOrNull { it.isNotEmpty() && it != "application/octet-stream" }
      ?: intentMime?.substringBefore(';')?.trim()?.lowercase()
    return raw?.takeIf { it.isNotEmpty() }
  }

  /** 提取文件名的小写扩展名，若无有效后缀则返回 null */
  private fun extractExtension(name: String?): String? {
    if (name.isNullOrBlank()) return null
    val dotIndex = name.lastIndexOf('.')
    if (dotIndex <= 0 || dotIndex >= name.lastIndex - 1) return null
    return name.substring(dotIndex + 1).trim().lowercase().takeIf { it.isNotEmpty() }
  }

  /** 流式读取 URI 字节并限制上限为 10 MB + 1 字节，超限立即中止防 OOM */
  private fun readUriBytesWithLimit(uri: Uri): ByteArray {
    val input = activity.contentResolver.openInputStream(uri)
      ?: throw IOException("无法打开外部文件输入流")
    input.use { stream ->
      val buffer = ByteArray(16 * 1024)
      val output = ByteArrayOutputStream()
      var total = 0
      while (true) {
        val read = stream.read(buffer)
        if (read < 0) break
        total += read
        if (total > MAX_EXTERNAL_FILE_BYTES) {
          throw FileTooLargeException()
        }
        output.write(buffer, 0, read)
      }
      return output.toByteArray()
    }
  }

  /** 使用严格 UTF-8 解码器拒绝包含非法字节序列的二进制文件 */
  private fun decodeStrictUtf8(bytes: ByteArray): String {
    val decoder = Charsets.UTF_8.newDecoder()
      .onMalformedInput(CodingErrorAction.REPORT)
      .onUnmappableCharacter(CodingErrorAction.REPORT)
    return decoder.decode(ByteBuffer.wrap(bytes)).toString()
  }

  /** 清理缓存目录中超过保留时长且非当前待消费的残留文件 */
  private fun cleanupStaleIncomingFiles() {
    val incomingDir = File(activity.cacheDir, INCOMING_DIR_NAME)
    if (!incomingDir.isDirectory) return
    val currentStaged = synchronized(lock) { pendingPayload?.stagedPath }
    val cutoff = System.currentTimeMillis() - STALE_FILE_AGE_MS
    incomingDir.listFiles()?.forEach { file ->
      if (file.isFile && file.absolutePath != currentStaged && file.lastModified() < cutoff) {
        deleteQuietly(file)
      }
    }
  }

  private fun deleteQuietly(file: File) {
    try {
      if (file.exists()) {
        file.delete()
      }
    } catch (_: Exception) {
      // 忽略临时文件清理异常
    }
  }

  private class FileTooLargeException : RuntimeException()
}
