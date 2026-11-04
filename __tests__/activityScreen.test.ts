// sort-imports-ignore
import { describe, expect, it, jest } from "@jest/globals";
import { act } from "react-test-renderer";
import { NativeAppEventEmitter, NativeModules } from "react-native";
import { useActivityActive } from "../src/activityScreen";
import { deferred, renderHook } from "./helpers/render";

jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  NativeModules: {
    ActivityScreen: {
      getActiveScreen: jest.fn<() => Promise<string | null>>(),
    },
  },
  NativeAppEventEmitter: {
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

describe("activity visibility", () => {
  it("keeps the main screen inactive until its activity is confirmed", async () => {
    const initial = deferred<string | null>();
    NativeModules.ActivityScreen.getActiveScreen.mockReturnValue(
      initial.promise
    );
    const hook = await renderHook(() => useActivityActive("pskey"));
    expect(hook.current).toBe(false);
    await act(async () => initial.resolve("pskey"));
    expect(hook.current).toBe(true);
  });

  it("deactivates the main screen on sharing and ignores an outdated initial reply", async () => {
    jest.mocked(NativeAppEventEmitter.addListener).mockClear();
    const initial = deferred<string | null>();
    NativeModules.ActivityScreen.getActiveScreen.mockReturnValue(
      initial.promise
    );
    const hook = await renderHook(() => useActivityActive("pskey"));
    const listener = jest.mocked(NativeAppEventEmitter.addListener).mock
      .calls[0][1];
    await act(async () => {
      listener("pskey");
    });
    expect(hook.current).toBe(true);
    await act(async () => {
      listener("pskeyShare");
    });
    expect(hook.current).toBe(false);
    await act(async () => initial.resolve("pskey"));
    expect(hook.current).toBe(false);
    await act(async () => {
      listener("pskey");
    });
    expect(hook.current).toBe(true);
  });
});
