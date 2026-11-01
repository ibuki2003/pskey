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
import { PermissionsAndroid, Platform } from "react-native";
import { makeNotification } from "../src/nativeNotifications";
import messageHandler, {
  registerServiceWorker,
  unregisterRegistration,
  unregisterServiceWorker,
} from "../src/notifications";
import { decryptMessage, loadPushKeys } from "../src/webPushCrypto";
import { FirebaseMessagingTypes } from "@react-native-firebase/messaging";
import { runInNewContext } from "node:vm";

jest.mock("react-native", () => ({
  Platform: { OS: "android", Version: 33 },
  PermissionsAndroid: {
    request: jest.fn<() => Promise<string>>(),
  },
}));
jest.mock("../src/i18n", () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));
jest.mock("../src/nativeNotifications", () => ({
  makeNotification: jest.fn<() => Promise<void>>(),
}));
jest.mock("../src/webPushCrypto", () => ({
  decryptMessage: jest.fn<() => Promise<string>>(),
  loadPushKeys: jest.fn<() => Promise<unknown>>(),
}));
jest.mock("@react-native-firebase/messaging", () => {
  const instance = { getToken: jest.fn<() => Promise<string>>() };
  instance.getToken.mockResolvedValue("fcm-token");
  return {
    __esModule: true,
    default: () => instance,
    getMessaging: () => instance,
    getToken: instance.getToken,
  };
});

const keys = {
  privateKey: "private-key",
  publicKey: "public-key",
  authSecret: "auth-secret",
};
const domain = "social.example";
const forwarder = "https://pskey-push.fuwa.dev";
const payload = {
  type: "notification",
  body: { id: "note-1", type: "app", header: "heading", body: "details" },
};
const message = (
  data: FirebaseMessagingTypes.RemoteMessage["data"] = {
    webpush_message: "ciphertext",
    src_domain: domain,
    name: "alice",
  }
): FirebaseMessagingTypes.RemoteMessage => ({
  messageId: "message-1",
  sentTime: 123456789,
  fcmOptions: {},
  data,
});

beforeEach(() => {
  jest.mocked(loadPushKeys).mockResolvedValue(keys);
  jest.mocked(decryptMessage).mockResolvedValue(JSON.stringify(payload));
  jest.mocked(makeNotification).mockResolvedValue(undefined);
  jest.mocked(PermissionsAndroid.request).mockResolvedValue("granted");
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected fetch"));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe("push message handling", () => {
  it("decrypts the message and passes content and delivery metadata to native notifications", async () => {
    await messageHandler(message());
    expect(decryptMessage).toHaveBeenCalledWith(
      "ciphertext",
      keys.privateKey,
      keys.publicKey,
      keys.authSecret
    );
    expect(makeNotification).toHaveBeenCalledTimes(1);
    expect(makeNotification).toHaveBeenCalledWith({
      id: "message-1",
      group: `@alice@${domain}`,
      subtitle: `@alice@${domain}`,
      server_domain: domain,
      when: "123456789",
      title: "heading",
      body: "details",
      iconUrl: undefined,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the server as the group without an account and supplies a missing timestamp", async () => {
    jest.spyOn(Date, "now").mockReturnValue(987654321);
    await messageHandler({
      ...message({ webpush_message: "ciphertext", src_domain: domain }),
      sentTime: undefined,
    });
    expect(makeNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        group: domain,
        subtitle: domain,
        when: "987654321",
      })
    );
  });

  it.each<FirebaseMessagingTypes.RemoteMessage["data"]>([
    undefined,
    {},
    { unrelated: "value" },
  ])(
    "ignores messages without an encrypted push payload: %j",
    async (input) => {
      await messageHandler({ ...message(), data: input });
      expect(loadPushKeys).not.toHaveBeenCalled();
      expect(decryptMessage).not.toHaveBeenCalled();
      expect(makeNotification).not.toHaveBeenCalled();
    }
  );

  it("does not decrypt or notify without saved keys", async () => {
    jest.mocked(loadPushKeys).mockResolvedValue(null);
    await messageHandler(message());
    expect(decryptMessage).not.toHaveBeenCalled();
    expect(makeNotification).not.toHaveBeenCalled();
  });

  it.each<FirebaseMessagingTypes.RemoteMessage["data"]>([
    { webpush_message: { value: "invalid" }, src_domain: domain },
    { webpush_message: "ciphertext", src_domain: { host: domain } },
    { webpush_message: "ciphertext" },
  ])(
    "ignores malformed required push fields before loading keys: %j",
    async (data) => {
      await messageHandler({ ...message(), data });
      expect(loadPushKeys).not.toHaveBeenCalled();
      expect(decryptMessage).not.toHaveBeenCalled();
      expect(makeNotification).not.toHaveBeenCalled();
    }
  );

  it("uses the server group when optional account metadata is not a string", async () => {
    await messageHandler(
      message({
        webpush_message: "ciphertext",
        src_domain: domain,
        name: { unexpected: true },
      })
    );
    expect(makeNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        group: domain,
        subtitle: domain,
      })
    );
  });

  it.each(["decryption", "json"])(
    "does not post a notification after a %s failure",
    async (failure) => {
      if (failure === "decryption") {
        jest.mocked(decryptMessage).mockRejectedValueOnce(new Error("bad key"));
      } else {
        jest.mocked(decryptMessage).mockResolvedValueOnce("not JSON");
      }
      await expect(messageHandler(message())).resolves.toBeUndefined();
      expect(makeNotification).not.toHaveBeenCalled();
    }
  );

  it("handles a native notification failure without rejecting the background handler", async () => {
    jest
      .mocked(makeNotification)
      .mockRejectedValueOnce(new Error("permission"));
    await expect(messageHandler(message())).resolves.toBeUndefined();
  });
});

describe("push subscription requests", () => {
  function mockResponse(value: unknown) {
    jest.mocked(fetch).mockResolvedValueOnce({
      json: async () => value,
    } as Response);
  }

  function requestBody(call: number) {
    return JSON.parse(String(jest.mocked(fetch).mock.calls[call][1]?.body));
  }

  async function runAccountScript(script: string) {
    const accountFetch = jest
      .fn<typeof fetch>()
      .mockResolvedValue({} as Response);
    const alert = jest.fn();
    await runInNewContext(script, {
      localStorage: {
        getItem: () =>
          JSON.stringify({ token: "account-token", username: "alice" }),
      },
      fetch: accountFetch,
      alert,
      console: { log: jest.fn() },
    });
    return { accountFetch, alert };
  }

  it.each(["unsupported platform", "permission denied", "missing keys"])(
    "stops registration before networking for %s",
    async (reason) => {
      if (reason === "unsupported platform") {
        jest.replaceProperty(Platform, "OS", "ios");
      } else if (reason === "permission denied") {
        jest.mocked(PermissionsAndroid.request).mockResolvedValue("denied");
      } else {
        jest.mocked(loadPushKeys).mockResolvedValue(null);
      }
      await expect(registerServiceWorker(domain)).rejects.toThrow();
      expect(fetch).not.toHaveBeenCalled();
    }
  );

  it.each([32, 33])(
    "registers on Android %s and generates an executable account subscription",
    async (version) => {
      jest.replaceProperty(Platform, "Version", version);
      mockResponse({ swPublickey: "vapid-key" });
      mockResponse({ id: "registration-1" });
      const script = await registerServiceWorker(domain);

      expect(PermissionsAndroid.request).toHaveBeenCalledTimes(
        version >= 33 ? 1 : 0
      );
      expect(fetch).toHaveBeenNthCalledWith(
        1,
        `https://${domain}/api/meta`,
        expect.objectContaining({ method: "POST" })
      );
      expect(requestBody(0)).toEqual({ detail: false });
      expect(fetch).toHaveBeenNthCalledWith(
        2,
        `${forwarder}/register`,
        expect.objectContaining({ method: "POST" })
      );
      expect(requestBody(1)).toEqual({
        token: "fcm-token",
        domain,
        vapid: "vapid-key",
      });

      const { accountFetch } = await runAccountScript(script);
      expect(accountFetch).toHaveBeenCalledTimes(1);
      expect(accountFetch.mock.calls[0][0]).toBe("/api/sw/register");
      expect(JSON.parse(String(accountFetch.mock.calls[0][1]?.body))).toEqual({
        i: "account-token",
        endpoint: `${forwarder}/push/registration-1/alice`,
        publickey: keys.publicKey,
        auth: keys.authSecret,
      });
    }
  );

  it("generates unsubscription for both legacy and account-specific endpoints", async () => {
    mockResponse({ id: "registration-1" });
    const script = await unregisterServiceWorker(domain);
    expect(requestBody(0)).toEqual({ token: "fcm-token", domain });
    const { accountFetch } = await runAccountScript(script);
    expect(
      accountFetch.mock.calls.map(([url, options]) => ({
        url,
        body: JSON.parse(String(options?.body)),
      }))
    ).toEqual([
      {
        url: "/api/sw/unregister",
        body: {
          i: "account-token",
          endpoint: `${forwarder}/push/registration-1`,
        },
      },
      {
        url: "/api/sw/unregister",
        body: {
          i: "account-token",
          endpoint: `${forwarder}/push/registration-1/alice`,
        },
      },
    ]);
  });

  it("removes the forwarding registration for the requested server", async () => {
    jest.mocked(fetch).mockResolvedValueOnce({} as Response);
    await unregisterRegistration(domain);
    expect(fetch).toHaveBeenCalledWith(
      `${forwarder}/unregister`,
      expect.objectContaining({ method: "POST" })
    );
    expect(requestBody(0)).toEqual({ token: "fcm-token", domain });
  });

  it("propagates registration network failures instead of returning a script", async () => {
    await expect(registerServiceWorker(domain)).rejects.toThrow(
      "Unexpected fetch"
    );
  });
});
