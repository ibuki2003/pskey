package dev.fuwa.pskey

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class MyAppPackage : BaseReactPackage() {

  override fun createViewManagers(reactContext: ReactApplicationContext) = listOf(
    ImagePickerManager()
  )

  override fun getModule(
    name: String,
    reactContext: ReactApplicationContext,
  ): NativeModule? = when (name) {
    "BackgroundColor" -> BackgroundColor(reactContext)
    "WebPushCrypto" -> WebPushCrypto(reactContext)
    "NativeNotifications" -> NativeNotifications(reactContext)
    "ActivityScreen" -> ActivityScreen(reactContext)
    else -> null
  }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      "BackgroundColor" to BackgroundColor::class.java,
      "WebPushCrypto" to WebPushCrypto::class.java,
      "NativeNotifications" to NativeNotifications::class.java,
      "ActivityScreen" to ActivityScreen::class.java,
    ).mapValues { (name, moduleClass) ->
      ReactModuleInfo(
        name = name,
        className = moduleClass.name,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = false,
      )
    }
  }
}
