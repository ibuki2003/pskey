import React from "react";
import { StyleProp, StyleSheet, TextStyle, ViewStyle } from "react-native";
import ImagedPickerNative from "./specs/ImagedPickerNativeComponent";

interface ImagedPickerProps {
  items: Array<{ value: string; label: string; imageUrl: string }>;
  selectedValue: string;

  onChange: (value: string) => void;

  style: StyleProp<ViewStyle & TextStyle>;
}

const ImagedPicker: React.FC<ImagedPickerProps> = (props) => {
  const [minHeight, setMinHeight] = React.useState(0);
  const { color, backgroundColor, ...layoutStyle } =
    StyleSheet.flatten(props.style) ?? {};
  const selectedIdx = React.useMemo(() => {
    return props.items.findIndex((item) => item.value === props.selectedValue);
  }, [props.items, props.selectedValue]);

  return (
    <ImagedPickerNative
      items={props.items.map((item) => ({
        label: item.label,
        imageUrl: item.imageUrl,
      }))}
      selected={selectedIdx}
      color={color}
      popupBackgroundColor={backgroundColor}
      onChange={(event) => {
        const idx = event.nativeEvent.position;
        const item = props.items[idx];
        // ネイティブ側は props が更新されるたびに選択を同期し直し、
        // そのときも onChange が発火する。現在値のエコーは無視する。
        if (!item || item.value === props.selectedValue) return;
        props.onChange(item.value);
      }}
      onMeasuredHeight={(event) => setMinHeight(event.nativeEvent.height)}
      // Spinner's native background contains the arrow; do not paint over it.
      style={[layoutStyle, { minHeight }]}
    />
  );
};

export default ImagedPicker;
