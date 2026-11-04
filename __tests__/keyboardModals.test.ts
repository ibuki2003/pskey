import React from "react";
import {
  Animated,
  DeviceEventEmitter,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import DialogModal from "react-native-dialog/lib/Modal";
import { ReactTestInstance, act } from "react-test-renderer";
import ScriptsEditor from "../src/components/scriptsEditor";
import { render } from "./helpers/render";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: "SafeAreaProvider",
  SafeAreaView: "SafeAreaView",
}));
jest.mock("../src/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  jest.spyOn(Animated, "timing").mockReturnValue({
    start: () => {},
    stop: () => {},
    reset: () => {},
  });
});

const keyboard = {
  duration: 0,
  easing: "keyboard",
  startCoordinates: { screenX: 0, screenY: 2424, width: 1080, height: 0 },
  endCoordinates: { screenX: 0, screenY: 1340, width: 1080, height: 1084 },
};

async function layout(root: ReactTestInstance, height: number) {
  await act(async () =>
    root.props.onLayout({
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 0, width: 1080, height } },
    })
  );
}

const modals = {
  dialog: async () => {
    const renderer = await render(
      React.createElement(DialogModal, { visible: true })
    );
    return renderer.root.findByType(KeyboardAvoidingView);
  },
  editor: async () => {
    const renderer = await render(
      React.createElement(ScriptsEditor, {
        title: "Scripts",
        value: [],
        updateValue: jest.fn(),
        style_fg: {},
        style_bg: {},
      })
    );
    await act(async () =>
      renderer.root.findAllByProps({ role: "button" })[0].props.onPress()
    );
    return renderer.root.findByType(KeyboardAvoidingView);
  },
};

describe.each(Object.entries(modals))("%s keyboard layout", (_, mount) => {
  it("shrinks to the keyboard boundary and restores flex layout when hidden", async () => {
    const avoiding = await mount();
    expect(avoiding.props.behavior).toBe("height");
    const root = avoiding.findAllByType(View)[0];
    await layout(root, 2424);
    await act(async () => DeviceEventEmitter.emit("keyboardDidShow", keyboard));
    expect(StyleSheet.flatten(root.props.style)).toMatchObject({
      height: 1340,
      flex: 0,
    });

    await layout(root, 1340);
    await act(async () => DeviceEventEmitter.emit("keyboardDidShow", keyboard));
    expect(StyleSheet.flatten(root.props.style).height).toBe(1340);

    await act(async () => DeviceEventEmitter.emit("keyboardDidHide", keyboard));
    expect(StyleSheet.flatten(root.props.style).height).toBeUndefined();
    expect(StyleSheet.flatten(root.props.style).flex).toBe(1);
  });

  it("does not subtract the keyboard twice when Android already resized the window", async () => {
    const avoiding = await mount();
    const root = avoiding.findAllByType(View)[0];
    await layout(root, 2424);
    await layout(root, 1340);
    await act(async () => DeviceEventEmitter.emit("keyboardDidShow", keyboard));
    expect(StyleSheet.flatten(root.props.style).height).toBeUndefined();
    expect(StyleSheet.flatten(root.props.style).flex).toBe(1);
  });
});

it("keeps the dialog's existing iOS keyboard handling without adding a second adjustment", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  expect((await modals.dialog()).props.behavior).toBeUndefined();
  expect((await modals.editor()).props.behavior).toBe("padding");
});
