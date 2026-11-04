package dev.fuwa.pskey

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class ActivityScreen(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {
  override fun getName() = "ActivityScreen"

  @ReactMethod
  fun getActiveScreen(promise: Promise) {
    reactApplicationContext.runOnUiQueueThread {
      promise.resolve(when (reactApplicationContext.currentActivity) {
        is ShareActivity -> "pskeyShare"
        is MainActivity -> "pskey"
        else -> null
      })
    }
  }

  @ReactMethod
  fun closeShare() {
    reactApplicationContext.runOnUiQueueThread {
      (reactApplicationContext.currentActivity as? ShareActivity)?.finish()
    }
  }

  companion object {
    fun notifyActive(application: MainApplication, screen: String?) {
      application.reactHost.currentReactContext
        ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        ?.emit("onActiveScreen", screen)
    }
  }
}
