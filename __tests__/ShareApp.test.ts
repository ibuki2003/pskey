// sort-imports-ignore
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act } from "react-test-renderer";
import { Alert, Pressable } from "react-native";
import ShareApp from "../src/ShareApp";
import ImagedPicker from "../src/ImagedPicker";
import Web from "../src/components/web";
import { closeShare } from "../src/activityScreen";
import { useServers } from "../src/serverConfig";
import { render } from "./helpers/render";

jest.mock("react-native", () => ({
  Alert: { alert: jest.fn() },
  BackHandler: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Pressable: "Pressable",
  Image: "Image",
  ScrollView: "ScrollView",
  StatusBar: "StatusBar",
  StyleSheet: { create: (styles: object) => styles },
  Text: "Text",
  View: "View",
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: "SafeAreaProvider",
  SafeAreaView: "SafeAreaView",
}));
jest.mock("react-native-webview", () => ({}));
jest.mock("../src/ImagedPicker", () => ({
  __esModule: true,
  default: "ImagedPicker",
}));
jest.mock("../src/components/web", () => ({
  __esModule: true,
  default: "Web",
}));
jest.mock("../src/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("../src/activityScreen", () => ({
  closeShare: jest.fn(),
  useActivityActive: () => true,
}));
jest.mock("../src/serverConfig", () => ({ useServers: jest.fn() }));
jest.mock("../src/useWebTheme", () => ({
  useWebTheme: () => ({
    theme: { foreground: "#000", background: "#fff" },
    isLight: true,
    setTheme: jest.fn(),
  }),
}));

const serverA = {
  domain: "a.example",
  name: "A",
  iconUrl: "",
  lastUsedAt: 2,
  userScripts: [],
};
const serverB = { ...serverA, domain: "b.example", name: "B", lastUsedAt: 1 };
const select = jest.fn();
const setThemeCache = jest.fn();

function serverState(selectedServer: typeof serverA | null = serverA) {
  return {
    servers: new Map([
      [serverA.domain, serverA],
      [serverB.domain, serverB],
    ]),
    selected: selectedServer?.domain ?? null,
    selectedServer,
    loading: false,
    select,
    setThemeCache,
  } as unknown as ReturnType<typeof useServers>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useServers).mockReturnValue(serverState());
});

describe("sharing screen", () => {
  it("injects the paste script only when the attachment button is pressed", async () => {
    const sharedFiles = [
      {
        path: "/__pskey_share/session/0",
        name: "photo.png",
        mimeType: "image/png",
      },
    ];
    const renderer = await render(
      React.createElement(ShareApp, { sharedText: "", sharedFiles })
    );
    const injectJavaScript = jest.fn();
    const web = renderer.root.findByType(Web);
    web.props.innerRef.current = { injectJavaScript };
    const button = renderer.root.findAllByType(Pressable)[1];
    expect(injectJavaScript).not.toHaveBeenCalled();
    await act(async () => button.props.onPress());
    expect(injectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining("/__pskey_share/session/0")
    );
    expect(button.props.disabled).toBe(true);
    await act(async () => web.props.onShareAttachmentDone());
    expect(button.props.disabled).toBe(false);
    await act(async () => button.props.onPress());
    await act(async () => web.props.onShareAttachmentDone("Failed to fetch"));
    expect(button.props.disabled).toBe(false);
    expect(Alert.alert).toHaveBeenCalledWith(
      "errorOccurred",
      "shareAttachmentFailed"
    );
  });

  it("opens the selected server's share form with the complete encoded text", async () => {
    const text = "日本語 & #?\nhttps://example.com/?a=1&b=2";
    const renderer = await render(
      React.createElement(ShareApp, { sharedText: text })
    );
    expect(renderer.root.findByType(Web).props.uri).toBe(
      `https://a.example/share?text=${encodeURIComponent(text)}`
    );
    expect(renderer.root.findByType(ImagedPicker).props.items).toHaveLength(2);
  });

  it("keeps server switching available and passes the original text to the next form", async () => {
    const renderer = await render(
      React.createElement(ShareApp, { sharedText: "original" })
    );
    renderer.root.findByType(ImagedPicker).props.onChange(serverB.domain);
    expect(select).toHaveBeenCalledWith(serverB.domain);
    jest.mocked(useServers).mockReturnValue(serverState(serverB));
    await act(async () => {
      renderer.update(
        React.createElement(ShareApp, { sharedText: "original" })
      );
    });
    expect(renderer.root.findByType(Web).props.uri).toBe(
      "https://b.example/share?text=original"
    );
  });

  it("closes explicitly and when Back reaches the root of the form", async () => {
    const renderer = await render(
      React.createElement(ShareApp, { sharedText: "" })
    );
    renderer.root.findByType(Pressable).props.onPress();
    renderer.root.findByType(Web).props.onBackAtRoot();
    expect(closeShare).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state without opening a WebView when no servers are registered", async () => {
    jest.mocked(useServers).mockReturnValue({
      ...serverState(null),
      servers: new Map(),
    });
    const renderer = await render(
      React.createElement(ShareApp, { sharedText: "" })
    );
    expect(renderer.root.findAllByType(Web)).toHaveLength(0);
    expect(JSON.stringify(renderer.toJSON())).toContain("shareNoServers");
  });
});
