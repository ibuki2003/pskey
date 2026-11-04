package dev.fuwa.pskey

import android.app.Application
import android.content.Context
import android.webkit.WebResourceRequest
import com.reactnativecommunity.webview.RNCWebViewClient
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.svg.SvgDecoder
import coil3.disk.DiskCache
import coil3.memory.MemoryCache
import coil3.network.cachecontrol.CacheControlCacheStrategy
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import okio.Path.Companion.toOkioPath
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication, SingletonImageLoader.Factory,
  RNCWebViewClient.RequestInterceptor {
  override fun interceptWebViewRequest(request: WebResourceRequest) =
    SharedFiles.intercept(contentResolver, request)

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList = PackageList(this).packages.apply {
        add(MyAppPackage())
      },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }

  override fun newImageLoader(context: Context): ImageLoader {
    return ImageLoader.Builder(context)
      .memoryCache {
        MemoryCache.Builder()
          .maxSizePercent(context, 0.25)
          .build()
      }
      .diskCache {
        DiskCache.Builder()
          .directory(this.cacheDir.resolve("image_cache").toOkioPath())
          .maxSizePercent(0.1)
          .build()
      }
      .components {
        add(SvgDecoder.Factory())
        add(OkHttpNetworkFetcherFactory(
          cacheStrategy = { CacheControlCacheStrategy() }
        ))
      }
      .build()
  }
}
