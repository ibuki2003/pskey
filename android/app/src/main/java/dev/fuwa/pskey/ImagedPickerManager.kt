package dev.fuwa.pskey

import android.util.Log
import android.view.View
import android.widget.AdapterView
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewProps
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event
import com.facebook.react.uimanager.events.EventDispatcher
import com.facebook.react.viewmanagers.ImagedPickerManagerDelegate
import com.facebook.react.viewmanagers.ImagedPickerManagerInterface


class ImagePickerManager :
  SimpleViewManager<ImagedPicker>(), ImagedPickerManagerInterface<ImagedPicker> {
  private val delegate = ImagedPickerManagerDelegate(this)

  override fun getDelegate(): ViewManagerDelegate<ImagedPicker> = delegate

  override fun getName() = REACT_CLASS

  override fun createViewInstance(reactContext: ThemedReactContext) =
    ImagedPicker(reactContext)

  @ReactProp(name = "items")
  override fun setItems(view: ImagedPicker, items: ReadableArray?) {
    if (items != null) {
      Log.i("pskey", items.toString())
      (view.adapter as ImagePickerAdapter).items =
        List(items.size()) { i ->
          val v = items.getMap(i)
          ImagePickerItem(
            v?.getString("label") ?: "",
            v?.getString("imageUrl") ?: "",
          )
        }
    }
  }

  @ReactProp(name = "selected")
  override fun setSelected(view: ImagedPicker, selected: Int) {
    view.setSelection = selected
  }

  override fun onAfterUpdateTransaction(view: ImagedPicker) {
    super.onAfterUpdateTransaction(view)
    // force refresh selection
    view.setSelection(view.setSelection)
  }

  @ReactProp(name = ViewProps.COLOR, customType = "Color")
  override fun setColor(view: ImagedPicker, color: Int?) {
    view.setColor(color)
  }

  @ReactProp(name = "popupBackgroundColor", customType = "Color")
  override fun setPopupBackgroundColor(view: ImagedPicker, backgroundColor: Int?) {
    view.setPopupBackgroundColor(backgroundColor)
  }

  override fun addEventEmitters(reactContext: ThemedReactContext, view: ImagedPicker) {
    val dispatcher = UIManagerHelper.getEventDispatcher(reactContext)
    if (dispatcher != null) {
      view.onMeasuredHeight = { height ->
        dispatcher.dispatchEvent(
          PickerMeasuredHeightEvent(UIManagerHelper.getSurfaceId(view), view.id, height)
        )
      }
      val eventEmitter = PickerEventEmitter(
        view,
        dispatcher
      )

      view.onItemSelectedListener = eventEmitter
    }
  }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    mapOf(PickerMeasuredHeightEvent.EVENT_NAME to mapOf(
      "registrationName" to "onMeasuredHeight"
    ))

  override fun onDropViewInstance(view: ImagedPicker) {
    view.onMeasuredHeight = null
    view.onItemSelectedListener = null
    super.onDropViewInstance(view)
  }

  override fun getExportedCustomBubblingEventTypeConstants(): Map<String, Any> {
    return mapOf(
      PickerItemSelectEvent.EVENT_NAME to mapOf(
        "phasedRegistrationNames" to mapOf(
          "bubbled" to "onChange"
        )
      )
    )
  }

  companion object {
    private const val REACT_CLASS = "ImagedPicker"
  }

  class PickerEventEmitter(
    private val picker: ImagedPicker,
    private val dispatcher: EventDispatcher,
  ) : AdapterView.OnItemSelectedListener {

    override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
      dispatcher.dispatchEvent(
        PickerItemSelectEvent(
          UIManagerHelper.getSurfaceId(picker),
          picker.id,
          position
        )
      )
    }

    override fun onNothingSelected(parent: AdapterView<*>?) {
    }

  }
}

// NOTE: code referred to react-native-picker (licensed under MIT License, Facebook, Inc.)
// https://github.com/react-native-picker/picker

internal class PickerItemSelectEvent(surfaceId: Int, viewTag: Int, private val position: Int) :
  Event<PickerItemSelectEvent>(surfaceId, viewTag) {

  override fun getEventData(): WritableMap {
    val eventData = Arguments.createMap()
    eventData.putInt("position", position)
    return eventData
  }

  override fun getEventName() = EVENT_NAME

  companion object {
    const val EVENT_NAME = "topChange"
  }
}

internal class PickerMeasuredHeightEvent(surfaceId: Int, viewTag: Int, private val height: Float) :
  Event<PickerMeasuredHeightEvent>(surfaceId, viewTag) {
  override fun getEventData(): WritableMap = Arguments.createMap().apply {
    putDouble("height", height.toDouble())
  }

  override fun getEventName() = EVENT_NAME

  companion object {
    const val EVENT_NAME = "topMeasuredHeight"
  }
}
