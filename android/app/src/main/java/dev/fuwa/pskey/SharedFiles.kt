package dev.fuwa.pskey

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Log
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap

// Only files from a live ShareActivity are exposed, never arbitrary content URIs.
object SharedFiles {
  const val PATH = "/__pskey_share/"
  data class File(val uri: Uri, val name: String, val mimeType: String)
  val sessions = ConcurrentHashMap<String, List<File>>()

  fun describe(resolver: ContentResolver, uri: Uri): File {
    var name = uri.lastPathSegment ?: "shared-file"
    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) name = it.getString(0) ?: name
    }
    return File(uri, name, resolver.getType(uri) ?: "application/octet-stream")
  }

  fun intercept(resolver: ContentResolver, request: WebResourceRequest): WebResourceResponse? {
    val url = request.url
    if (url.scheme != "https" || !url.path.orEmpty().startsWith(PATH)) return null
    val parts = url.pathSegments
    val file = if (parts.size == 3 && request.method == "GET") {
      parts[2].toIntOrNull()?.let { sessions[parts[1]]?.getOrNull(it) }
    } else null
    if (file == null) return error(404, "Not Found")

    return try {
      val stream = resolver.openInputStream(file.uri) ?: return error(404, "Not Found")
      WebResourceResponse(
        file.mimeType, null, 200, "OK",
        mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff"),
        stream,
      )
    } catch (e: IOException) {
      Log.e("PskeyShare", "Cannot open shared file", e)
      error(500, "Internal Server Error")
    } catch (e: SecurityException) {
      Log.e("PskeyShare", "Shared file permission denied", e)
      error(403, "Forbidden")
    }
  }

  private fun error(status: Int, reason: String) =
    WebResourceResponse(
      "text/plain", "utf-8", status, reason,
      mapOf("Cache-Control" to "no-store"),
      ByteArrayInputStream(reason.toByteArray()),
    )
}
