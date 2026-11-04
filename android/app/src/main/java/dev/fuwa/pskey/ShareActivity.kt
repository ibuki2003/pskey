package dev.fuwa.pskey

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.util.UUID

class ShareActivity : ReactActivity() {
  private val session = UUID.randomUUID().toString()
  private val sharedFiles by lazy {
    val uris = if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
      if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
      }
    } else {
      val uri = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
      }
      listOfNotNull(uri)
    }
    uris.map { SharedFiles.describe(contentResolver, it) }.also {
      SharedFiles.sessions[session] = it
    }
  }

  override fun getMainComponentName() = "pskeyShare"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName) {
      override fun getLaunchOptions(): Bundle = Bundle().apply {
        putString("sharedText", intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: "")
        putParcelableArrayList("sharedFiles", ArrayList(sharedFiles.mapIndexed { index, file ->
          Bundle().apply {
            putString("path", "${SharedFiles.PATH}$session/$index")
            putString("uri", file.uri.toString())
            putString("name", file.name)
            putString("mimeType", file.mimeType)
          }
        }))
      }
    }

  override fun onDestroy() {
    SharedFiles.sessions.remove(session)
    super.onDestroy()
  }

  override fun onResume() {
    super.onResume()
    ActivityScreen.notifyActive(application as MainApplication, "pskeyShare")
  }

  override fun onPause() {
    ActivityScreen.notifyActive(application as MainApplication, null)
    super.onPause()
  }
}
