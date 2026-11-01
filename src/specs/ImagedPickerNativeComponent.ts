import {
  type CodegenTypes,
  type ColorValue,
  type HostComponent,
  type ViewProps,
  codegenNativeComponent,
} from "react-native";

export interface NativeProps extends ViewProps {
  items: ReadonlyArray<Readonly<{ label: string; imageUrl: string }>>;
  selected?: CodegenTypes.WithDefault<CodegenTypes.Int32, 0>;
  color?: ColorValue;
  popupBackgroundColor?: ColorValue;
  onChange?: CodegenTypes.BubblingEventHandler<
    Readonly<{ position: CodegenTypes.Int32 }>
  >;
  onMeasuredHeight?: CodegenTypes.DirectEventHandler<
    Readonly<{ height: CodegenTypes.Float }>
  >;
}

export default codegenNativeComponent<NativeProps>("ImagedPicker", {
  excludedPlatforms: ["iOS"],
}) as HostComponent<NativeProps>;
