import React from "react";
import { NativeSyntheticEvent, StyleSheet } from "react-native";
import { act } from "react-test-renderer";
import ImagedPicker from "../src/ImagedPicker";
import NativePicker, {
  NativeProps,
} from "../src/specs/ImagedPickerNativeComponent";
import { render } from "./helpers/render";
import { describe, expect, it, jest } from "@jest/globals";

jest.mock("../src/specs/ImagedPickerNativeComponent", () => ({
  __esModule: true,
  default: "NativePicker",
}));

const items = [
  { value: "one", label: "One", imageUrl: "https://example.invalid/one.png" },
  { value: "two", label: "Two", imageUrl: "https://example.invalid/two.svg" },
];

const event = <T>(nativeEvent: T) =>
  ({ nativeEvent }) as NativeSyntheticEvent<T>;

describe("ImagedPicker", () => {
  it("passes theme colors as props without painting over the native arrow", async () => {
    const renderer = await render(
      React.createElement(ImagedPicker, {
        items,
        selectedValue: "two",
        onChange: jest.fn(),
        style: [{ color: "#fff" }, { backgroundColor: "#123456", flex: 1 }],
      })
    );
    const props = renderer.root.findByType(NativePicker).props as NativeProps;
    expect(props.items).toEqual(
      items.map(({ label, imageUrl }) => ({ label, imageUrl }))
    );
    expect(props.selected).toBe(1);
    expect(props.color).toBe("#fff");
    expect(props.popupBackgroundColor).toBe("#123456");
    expect(StyleSheet.flatten(props.style)).toEqual({
      flex: 1,
      minHeight: 0,
    });
  });

  it("recalculates the index when items change without a value change", async () => {
    const props = {
      items,
      selectedValue: "two",
      onChange: jest.fn(),
      style: {},
    };
    const renderer = await render(React.createElement(ImagedPicker, props));
    await act(async () => {
      renderer.update(
        React.createElement(ImagedPicker, {
          ...props,
          items: [...items].reverse(),
        })
      );
    });
    expect(renderer.root.findByType(NativePicker).props.selected).toBe(0);
  });

  it("maps selection events to values and ignores invalid positions", async () => {
    const onChange = jest.fn();
    const renderer = await render(
      React.createElement(ImagedPicker, {
        items,
        selectedValue: "one",
        onChange,
        style: {},
      })
    );
    const props = renderer.root.findByType(NativePicker).props as NativeProps;
    props.onChange!(event({ position: 1 }));
    props.onChange!(event({ position: -1 }));
    props.onChange!(event({ position: 2 }));
    expect(onChange.mock.calls).toEqual([["two"]]);
  });

  it("reflects the measured native height without replacing layout styles", async () => {
    const renderer = await render(
      React.createElement(ImagedPicker, {
        items,
        selectedValue: "one",
        onChange: jest.fn(),
        style: { height: "100%", flex: 1 },
      })
    );
    await act(async () => {
      const props = renderer.root.findByType(NativePicker).props as NativeProps;
      props.onMeasuredHeight!(event({ height: 48 }));
    });
    const props = renderer.root.findByType(NativePicker).props as NativeProps;
    expect(StyleSheet.flatten(props.style)).toEqual({
      height: "100%",
      flex: 1,
      minHeight: 48,
    });
  });
});
