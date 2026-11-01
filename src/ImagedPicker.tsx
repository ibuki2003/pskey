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
  const style = StyleSheet.flatten(props.style);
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
      color={style?.color}
      popupBackgroundColor={style?.backgroundColor}
      onChange={(event) => {
        const idx = event.nativeEvent.position;
        const item = props.items[idx];
        if (item) props.onChange(item.value);
      }}
      onMeasuredHeight={(event) => setMinHeight(event.nativeEvent.height)}
      style={[props.style, { minHeight }]}
    />
  );
};

export default ImagedPicker;
