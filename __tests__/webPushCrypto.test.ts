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
import storage from "../src/storage";
import {
  generateAuthSecret,
  generateKeyPair,
  loadPushKeys,
  usePushKeys,
} from "../src/webPushCrypto";
import { act } from "react-test-renderer";
import { deferred, renderHook } from "./helpers/render";

jest.mock("react-native", () => ({
  NativeModules: {
    WebPushCrypto: {
      generateKeyPair: jest.fn(),
      generateAuthSecret: jest.fn(),
      decryptMessage: jest.fn(),
    },
  },
}));
jest.mock("../src/storage", () => ({
  __esModule: true,
  default: {
    load: jest.fn<() => Promise<unknown>>(),
    save: jest.fn<() => Promise<void>>(),
  },
}));

const keys = {
  publicKey: "public-key",
  privateKey: "private-key",
  authSecret: "auth-secret",
};

describe("loading persisted push keys", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("retrieves a complete saved key set", async () => {
    jest.mocked(storage.load).mockResolvedValue(keys);
    await expect(loadPushKeys()).resolves.toEqual(keys);
    expect(storage.load).toHaveBeenCalledWith({ key: "pushKeys" });
  });

  it.each([
    null,
    undefined,
    {},
    ...Object.keys(keys).map((missing) =>
      Object.fromEntries(
        Object.entries(keys).filter(([key]) => key !== missing)
      )
    ),
  ])(
    "returns no keys for absent or incomplete stored data: %j",
    async (data) => {
      jest.mocked(storage.load).mockResolvedValue(data);
      await expect(loadPushKeys()).resolves.toBeNull();
    }
  );

  it("treats a storage failure as unavailable keys", async () => {
    jest
      .mocked(storage.load)
      .mockRejectedValue(new Error("storage unavailable"));
    await expect(loadPushKeys()).resolves.toBeNull();
  });
});

describe("push key initialization", () => {
  beforeEach(() => {
    jest.mocked(storage.save).mockResolvedValue(undefined);
    jest.mocked(generateKeyPair).mockResolvedValue({
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    });
    jest.mocked(generateAuthSecret).mockResolvedValue(keys.authSecret);
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("waits for saved keys and reuses them without generating or saving replacements", async () => {
    const loaded = deferred<typeof keys>();
    jest.mocked(storage.load).mockReturnValue(loaded.promise);
    const hook = await renderHook(usePushKeys);
    expect(hook.current).toBeNull();
    expect(generateKeyPair).not.toHaveBeenCalled();
    await act(async () => loaded.resolve(keys));
    expect(hook.current).toEqual(keys);
    await hook.rerender();
    expect(storage.load).toHaveBeenCalledTimes(1);
    expect(generateKeyPair).not.toHaveBeenCalled();
    expect(generateAuthSecret).not.toHaveBeenCalled();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it("publishes and saves a complete set only after both key generation operations finish", async () => {
    const pair = deferred<{ publicKey: string; privateKey: string }>();
    const auth = deferred<string>();
    jest.mocked(storage.load).mockResolvedValue(null);
    jest.mocked(generateKeyPair).mockReturnValue(pair.promise);
    jest.mocked(generateAuthSecret).mockReturnValue(auth.promise);
    const hook = await renderHook(usePushKeys);
    expect(generateKeyPair).toHaveBeenCalledTimes(1);
    expect(generateAuthSecret).toHaveBeenCalledTimes(1);
    expect(hook.current).toBeNull();
    await act(async () => auth.resolve(keys.authSecret));
    expect(hook.current).toBeNull();
    expect(storage.save).not.toHaveBeenCalled();
    await act(async () =>
      pair.resolve({
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
      })
    );
    expect(hook.current).toEqual(keys);
    expect(storage.save).toHaveBeenCalledWith({ key: "pushKeys", data: keys });
    await hook.rerender();
    expect(generateKeyPair).toHaveBeenCalledTimes(1);
    expect(storage.save).toHaveBeenCalledTimes(1);
  });

  it.each(["incomplete", "unreadable"])(
    "replaces %s saved keys with a complete generated set",
    async (reason) => {
      if (reason === "incomplete") {
        jest
          .mocked(storage.load)
          .mockResolvedValue({ publicKey: "old-public-key" });
      } else {
        jest
          .mocked(storage.load)
          .mockRejectedValue(new Error("storage failure"));
      }
      const hook = await renderHook(usePushKeys);
      expect(hook.current).toEqual(keys);
      expect(storage.save).toHaveBeenCalledWith({
        key: "pushKeys",
        data: keys,
      });
    }
  );
});
