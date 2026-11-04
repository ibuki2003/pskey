// sort-imports-ignore
// Mock factories need Jest initialized before the mocked modules are imported.
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import React from "react";
import { act } from "react-test-renderer";
import { runInNewContext } from "node:vm";
import { Alert, BackHandler, Share, ToastAndroid } from "react-native";
import Dialog from "react-native-dialog";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import Web, {
  WVRequester,
  WebViewRequestTimeoutError,
} from "../src/components/web";
import { ScriptsList } from "../src/scriptsConfig";
import { render } from "./helpers/render";

jest.mock("react-native", () => ({
  Alert: { alert: jest.fn<typeof Alert.alert>() },
  BackHandler: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
    exitApp: jest.fn(),
  },
  ToastAndroid: { show: jest.fn(), SHORT: 0 },
  Share: { share: jest.fn<() => Promise<{ action: string }>>() },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("react-native-dialog", () => ({
  __esModule: true,
  default: {
    Container: "DialogContainer",
    Title: "DialogTitle",
    Description: "DialogDescription",
    Button: "DialogButton",
  },
}));
jest.mock("react-native-webview", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    WebView: (props: Record<string, unknown>) =>
      React.createElement("MockWebView", { ...props, ref: undefined }),
  };
});

beforeEach(() => {
  jest.mocked(Share.share).mockResolvedValue({
    action: "sharedAction",
    activityType: undefined,
  });
});
afterEach(() => {
  jest.clearAllMocks();
});

async function mount(
  userScripts?: ScriptsList,
  options?: { active?: boolean; onBackAtRoot?: () => void }
) {
  const injectJavaScript = jest.fn<(script: string) => void>();
  const goBack = jest.fn();
  const innerRef: React.RefObject<WebView<object>> = {
    current: {
      injectJavaScript,
      goBack,
    } as unknown as WebView<object>,
  };
  const requesterRef: React.MutableRefObject<WVRequester | null> = {
    current: null,
  };
  const onThemeChange = jest.fn();
  const renderer = await render(
    React.createElement(Web, {
      uri: "https://social.example",
      innerRef,
      requesterRef,
      onThemeChange,
      userScripts,
      ...options,
    })
  );
  const props = () =>
    renderer.root.findByType(WebView).props as React.ComponentProps<
      typeof WebView<object>
    >;
  return {
    renderer,
    injectJavaScript,
    goBack,
    requesterRef,
    onThemeChange,
    props,
    async send(payload: object) {
      await act(async () => {
        props().onMessage!({
          nativeEvent: { data: JSON.stringify(payload) },
        } as WebViewMessageEvent);
      });
    },
  };
}

describe("WebView request/response protocol", () => {
  describe("timeout recovery", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    async function timeOut(web: Awaited<ReturnType<typeof mount>>) {
      const result = web.requesterRef.current!("42");
      const rejected = expect(result).rejects.toBeInstanceOf(
        WebViewRequestTimeoutError
      );
      await act(async () => jest.advanceTimersByTime(10_000));
      await rejected;
    }

    it("rejects and logs every timeout but alerts only once until a reply arrives", async () => {
      const web = await mount();
      const first = web.requesterRef.current!("1").catch((e) => e);
      const second = web.requesterRef.current!("2").catch((e) => e);
      await act(async () => jest.advanceTimersByTime(10_000));
      expect(await first).toBeInstanceOf(WebViewRequestTimeoutError);
      expect(await second).toBeInstanceOf(WebViewRequestTimeoutError);
      await timeOut(web);
      expect(console.error).toHaveBeenCalledTimes(3);
      expect(Alert.alert).toHaveBeenCalledTimes(1);

      const recovered = web.requesterRef.current!("42");
      const postMessage = jest.fn<(value: string) => void>();
      const calls = web.injectJavaScript.mock.calls;
      runInNewContext(calls[calls.length - 1][0], {
        window: { ReactNativeWebView: { postMessage } },
      });
      await web.send(JSON.parse(postMessage.mock.calls[0][0]));
      await expect(recovered).resolves.toBe("42");
      await timeOut(web);
      expect(Alert.alert).toHaveBeenCalledTimes(2);
    });

    it("recreates the WebView and allows a new notification using the reload button", async () => {
      const web = await mount();
      const previous = web.renderer.root.findByType(WebView);
      await timeOut(web);
      const reload = jest.mocked(Alert.alert).mock.calls[0][2]![1];
      await act(async () => reload.onPress!());
      expect(web.renderer.root.findByType(WebView)).not.toBe(previous);
      await timeOut(web);
      expect(Alert.alert).toHaveBeenCalledTimes(2);
    });

    it("does not show alerts for requests belonging to an unmounted WebView", async () => {
      const web = await mount();
      const result = web.requesterRef.current!("42").catch((e) => e);
      await act(async () => web.renderer.unmount());
      await act(async () => jest.advanceTimersByTime(10_000));
      expect(await result).toBeInstanceOf(WebViewRequestTimeoutError);
      expect(console.error).toHaveBeenCalledTimes(1);
      expect(Alert.alert).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['"quotes \\" and newline\\n日本語"', 'quotes " and newline\n日本語'],
    ['({ count: 2, values: ["a", "b"] })', '{"count":2,"values":["a","b"]}'],
    ["42", "42"],
    ["null", "null"],
  ])(
    "executes safely quoted requests and returns normalized results: %s",
    async (source, expected) => {
      const web = await mount();
      const result = web.requesterRef.current!(source);
      const postMessage = jest.fn<(value: string) => void>();
      runInNewContext(web.injectJavaScript.mock.calls[0][0], {
        window: { ReactNativeWebView: { postMessage } },
      });
      expect(postMessage).toHaveBeenCalledTimes(1);
      await web.send(JSON.parse(postMessage.mock.calls[0][0]));
      await expect(result).resolves.toBe(expected);
    }
  );

  it("correlates concurrent replies even when they arrive in reverse order", async () => {
    const web = await mount();
    const first = web.requesterRef.current!('"first"');
    const second = web.requesterRef.current!('"second"');
    const responses: object[] = [];
    for (const [script] of web.injectJavaScript.mock.calls) {
      runInNewContext(script, {
        window: {
          ReactNativeWebView: {
            postMessage: (value: string) => responses.push(JSON.parse(value)),
          },
        },
      });
    }
    await web.send(responses[1]);
    await web.send(responses[0]);
    await expect(first).resolves.toBe("first");
    await expect(second).resolves.toBe("second");
  });

  it("rejects the corresponding request when the injected script throws", async () => {
    const web = await mount();
    const result = web.requesterRef.current!(
      'throw new Error("script failed")'
    );
    const rejected = expect(result).rejects.toBe("Error: script failed");
    const postMessage = jest.fn<(value: string) => void>();
    runInNewContext(web.injectJavaScript.mock.calls[0][0], {
      window: { ReactNativeWebView: { postMessage } },
    });
    await web.send(JSON.parse(postMessage.mock.calls[0][0]));
    await rejected;
  });

  it("ignores replies for unknown keys without disturbing a pending request", async () => {
    const web = await mount();
    const pending = web.requesterRef.current!('"expected"');
    const settled = jest.fn();
    void pending.then(settled);
    await web.send({ type: "response", key: "unknown-key", value: "wrong" });
    await web.send({
      type: "responseError",
      key: "unknown-key",
      value: "wrong",
    });
    expect(settled).not.toHaveBeenCalled();
    const postMessage = jest.fn<(value: string) => void>();
    runInNewContext(web.injectJavaScript.mock.calls[0][0], {
      window: { ReactNativeWebView: { postMessage } },
    });
    const response = JSON.parse(postMessage.mock.calls[0][0]);
    await web.send(response);
    await web.send(response);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledWith("expected");
  });
});

describe("messages received from the page", () => {
  it("converts a theme message into foreground and background colors", async () => {
    const web = await mount();
    await web.send({ type: "theme", value: "#123456;rgb(1, 2, 3)" });
    expect(web.onThemeChange).toHaveBeenCalledWith({
      foreground: "#123456",
      background: "rgb(1, 2, 3)",
    });
    expect(Share.share).not.toHaveBeenCalled();
  });

  it.each([
    [
      { text: "description", url: "https://example.test" },
      "description https://example.test",
    ],
    [{ text: "description" }, "description"],
    [{ url: "https://example.test" }, "https://example.test"],
  ])(
    "adapts Web Share data without inserting missing fields: %j",
    async (value, message) => {
      const web = await mount();
      await web.send({ type: "share", value: { title: "subject", ...value } });
      expect(Share.share).toHaveBeenCalledWith(
        {
          title: "subject",
          message,
          url: "url" in value ? value.url : undefined,
        },
        { dialogTitle: "subject", subject: "subject" }
      );
    }
  );

  it("does not open native sharing when both text and URL are absent", async () => {
    const web = await mount();
    await web.send({ type: "share", value: { title: "only a title" } });
    expect(Share.share).not.toHaveBeenCalled();
  });

  it("reports native sharing errors without rejecting the message handler", async () => {
    const error = new Error("sharing unavailable");
    jest.mocked(Share.share).mockRejectedValueOnce(error);
    const report = jest.spyOn(console, "error").mockImplementation(() => {});
    const web = await mount();
    await web.send({ type: "share", value: { text: "content" } });
    expect(report).toHaveBeenCalledWith(error);
  });

  it("ignores unknown message types without triggering native actions", async () => {
    const report = jest.spyOn(console, "log").mockImplementation(() => {});
    const web = await mount();
    await web.send({ type: "future-message", value: "unknown" });
    expect(report).toHaveBeenCalled();
    expect(web.onThemeChange).not.toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
    expect(web.injectJavaScript).not.toHaveBeenCalled();
  });

  it("quotes the requested image URL when generating a download script", async () => {
    const web = await mount();
    const url = 'https://images.example/a?name="quoted"&line=\nnext';
    await web.send({ type: "pressImage", value: url });
    const confirm = web.renderer.root
      .findAllByType(Dialog.Button)
      .find((button) => button.props.label === "OK")!;
    await act(async () => confirm.props.onPress());
    const link = {
      href: "",
      download: "unchanged",
      target: "",
      click: jest.fn(),
    };
    const createElement = jest
      .fn<(tag: string) => typeof link>()
      .mockReturnValue(link);
    runInNewContext(web.injectJavaScript.mock.calls[0][0], {
      document: { createElement },
    });
    expect(createElement).toHaveBeenCalledWith("a");
    expect(link).toMatchObject({ href: url, download: "", target: "_blank" });
    expect(link.click).toHaveBeenCalledTimes(1);
  });
});

describe("injected page scripts", () => {
  it("runs only enabled scripts, preserving order, quoting and error isolation", async () => {
    const web = await mount([
      { content: 'events.push("first \\"quoted\\"");', enabled: true },
      { content: 'events.push("disabled");', enabled: false },
      { content: 'throw new Error("user script failed");', enabled: true },
      { content: 'events.push("last\\nline");', enabled: true },
    ]);
    const events: string[] = [];
    const alert = jest.fn();
    // No native bridge: the base script exits, but user scripts still execute.
    const completion = runInNewContext(
      web.props().injectedJavaScriptBeforeContentLoaded!,
      { window: {}, events, alert }
    );
    expect(events).toEqual(['first "quoted"', "last\nline"]);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(String(alert.mock.calls[0][0])).toContain("user script failed");
    expect(completion).toBe(true);
  });

  it("forwards page theme changes and sharing, preserving an existing share implementation", async () => {
    const web = await mount();
    const postMessage = jest.fn<(value: string) => void>();
    const listeners = new Map<string, () => void>();
    const styles: Record<string, string> = {
      "--MI_THEME-fg": "#112233",
      "--bg": "#ddeeff",
    };
    let observeTheme!: () => void;
    const navigator: { share?: (value: object) => void } = {};
    const context = {
      window: {
        ReactNativeWebView: { postMessage },
        addEventListener: (type: string, listener: () => void) =>
          listeners.set(type, listener),
      },
      document: {
        documentElement: { addEventListener: jest.fn() },
        body: { addEventListener: jest.fn() },
      },
      getComputedStyle: () => ({
        getPropertyValue: (key: string) => styles[key] ?? "",
      }),
      MutationObserver: class {
        constructor(callback: () => void) {
          observeTheme = callback;
        }
        observe() {}
      },
      setInterval: jest.fn(),
      setTimeout: jest.fn(),
      navigator,
    };
    const script = web.props().injectedJavaScriptBeforeContentLoaded!;
    runInNewContext(script, context);
    listeners.get("load")!();
    observeTheme();
    observeTheme();
    expect(postMessage.mock.calls.map(([value]) => JSON.parse(value))).toEqual([
      { type: "theme", value: "#112233;#ddeeff" },
    ]);
    navigator.share!({ text: "from page" });
    expect(JSON.parse(postMessage.mock.calls[1][0])).toEqual({
      type: "share",
      value: { text: "from page" },
    });
    const existingShare = jest.fn();
    navigator.share = existingShare;
    runInNewContext(script, context);
    expect(navigator.share).toBe(existingShare);
  });

  it("unsubscribes the native back handler when unmounted", async () => {
    const subscription = { remove: jest.fn() };
    jest.mocked(BackHandler.addEventListener).mockReturnValueOnce(subscription);
    const web = await mount();
    expect(BackHandler.addEventListener).toHaveBeenCalledWith(
      "hardwareBackPress",
      expect.any(Function)
    );
    web.props().onNavigationStateChange!({
      canGoBack: true,
    } as Parameters<
      NonNullable<ReturnType<typeof web.props>["onNavigationStateChange"]>
    >[0]);
    expect(
      jest.mocked(BackHandler.addEventListener).mock.calls[0][1]({
        type: "hardwareBackPress",
        timeStamp: 0,
      })
    ).toBe(true);
    expect(web.goBack).toHaveBeenCalledTimes(1);
    await act(async () => web.renderer.unmount());
    expect(subscription.remove).toHaveBeenCalledTimes(1);
  });

  it("does not intercept Back for an inactive activity", async () => {
    await mount(undefined, { active: false });
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
  });

  it("shows a toast at the root and exits on a second Back within two seconds", async () => {
    const clock = jest.spyOn(Date, "now");
    try {
      const web = await mount();
      const back = jest.mocked(BackHandler.addEventListener).mock.calls[0][1];
      const event = { type: "hardwareBackPress" as const, timeStamp: 0 };
      clock.mockReturnValue(1000);
      expect(back(event)).toBe(true);
      expect(ToastAndroid.show).toHaveBeenCalledWith(
        "pressBackAgainToExit",
        ToastAndroid.SHORT
      );
      expect(BackHandler.exitApp).not.toHaveBeenCalled();
      clock.mockReturnValue(3000);
      back(event);
      expect(ToastAndroid.show).toHaveBeenCalledTimes(2);
      expect(BackHandler.exitApp).not.toHaveBeenCalled();
      clock.mockReturnValue(4000);
      back(event);
      expect(BackHandler.exitApp).toHaveBeenCalledTimes(1);
      expect(web.goBack).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it("closes the share screen at the root, but navigates WebView history otherwise", async () => {
    const close = jest.fn();
    const web = await mount(undefined, { onBackAtRoot: close });
    const back = jest.mocked(BackHandler.addEventListener).mock.calls[0][1];
    const event = { type: "hardwareBackPress" as const, timeStamp: 0 };
    back(event);
    expect(close).toHaveBeenCalledTimes(1);
    expect(web.goBack).not.toHaveBeenCalled();

    web.props().onNavigationStateChange!({
      canGoBack: true,
    } as Parameters<
      NonNullable<ReturnType<typeof web.props>["onNavigationStateChange"]>
    >[0]);
    back(event);
    expect(close).toHaveBeenCalledTimes(1);
    expect(web.goBack).toHaveBeenCalledTimes(1);
  });

  it("signals page readiness only once the splash has become transparent", async () => {
    const web = await mount();
    const splash = { style: { opacity: "1" } };
    const dispatchEvent = jest.fn();
    const setInterval = jest
      .fn<(callback: () => void, delay: number) => number>()
      .mockReturnValue(1);
    const clearInterval = jest.fn();
    runInNewContext(web.props().injectedJavaScriptBeforeContentLoaded!, {
      window: {
        ReactNativeWebView: { postMessage: jest.fn() },
        addEventListener: jest.fn(),
        dispatchEvent,
      },
      document: { getElementById: () => splash },
      navigator: { share: jest.fn() },
      Event: class {
        constructor(public type: string) {}
      },
      setInterval,
      clearInterval,
    });
    const check = setInterval.mock.calls[0][0];
    check();
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(clearInterval).not.toHaveBeenCalled();
    splash.style.opacity = "0";
    check();
    expect(clearInterval).toHaveBeenCalledWith(1);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "MKReady" })
    );
  });
});
