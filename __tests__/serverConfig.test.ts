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
import { act } from "react-test-renderer";
import { deferred, renderHook } from "./helpers/render";
import storage from "../src/storage";
import { ServerConfig, useServers } from "../src/serverConfig";

jest.mock("../src/storage", () => ({
  __esModule: true,
  default: {
    getAllDataForKey: jest.fn<() => Promise<unknown[]>>(),
    save: jest.fn<() => Promise<void>>(),
    remove: jest.fn<() => Promise<void>>(),
  },
}));

const first = "first.example";
const second = "second.example";
const server = (domain: string, lastUsedAt: number): ServerConfig => ({
  domain,
  name: domain,
  iconUrl: `https://${domain}/icon.png`,
  lastUsedAt,
  userScripts: [],
});

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(5000);
  jest.mocked(storage.getAllDataForKey).mockResolvedValue([]);
  jest.mocked(storage.save).mockResolvedValue(undefined);
  jest.mocked(storage.remove).mockResolvedValue(undefined);
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const domain = new URL(String(input)).hostname;
    return {
      ok: true,
      json: async () => ({
        name: `Updated ${domain}`,
        iconUrl: `https://${domain}/new.png`,
      }),
    } as Response;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe("stored server migration", () => {
  it("loads legacy scripts without losing disabled scripts or saved timestamps", async () => {
    jest.mocked(storage.getAllDataForKey).mockResolvedValue([
      {
        domain: first,
        name: "legacy",
        iconUrl: "",
        userScripts: [
          "run();",
          null,
          "",
          { content: "disabled();", enabled: false },
        ],
      },
      server(second, 1000),
    ]);
    const hook = await renderHook(() => useServers(null));
    expect(storage.getAllDataForKey).toHaveBeenCalledWith("servers");
    expect(hook.current.loading).toBe(false);
    expect(hook.current.servers.get(first)).toMatchObject({
      lastUsedAt: 5000,
      userScripts: [
        { content: "run();", enabled: true },
        { content: "disabled();", enabled: false },
      ],
    });
    expect(hook.current.servers.get(second)?.lastUsedAt).toBe(1000);
    expect(hook.current.selected).toBe(first);
  });

  it("supplies scripts for records saved before that field existed", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([
        { domain: first, name: first, iconUrl: "", lastUsedAt: 100 },
      ]);
    const hook = await renderHook(() => useServers(null));
    expect(hook.current.servers.get(first)?.userScripts).toEqual([]);
    expect(hook.current.servers.get(first)?.lastUsedAt).toBe(100);
  });
});

describe("server selection and persistence", () => {
  it.each([
    [{ src: "https://example/icon.png" }, "https://example/icon.png"],
    [[{ src: "https://example/array.png" }], "https://example/array.png"],
    [[{}, { src: "https://example/next.png" }], "https://example/next.png"],
    [[], "https://example/thumbnail.png"],
    [null, "https://example/thumbnail.png"],
  ])("falls back to instance metadata with icon %j", async (icon, iconUrl) => {
    jest.mocked(fetch).mockImplementation(async (input) => {
      if (String(input).endsWith("/api/meta")) {
        return { ok: false, status: 404 } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          name: "Mastodon",
          icon,
          thumbnail: { url: "https://example/thumbnail.png" },
        }),
      } as Response;
    });
    const hook = await renderHook(() => useServers(null));
    await act(async () => hook.current.add(first));
    expect(fetch).toHaveBeenCalledWith(`https://${first}/api/v2/instance`);
    expect(hook.current.servers.get(first)).toMatchObject({
      name: "Mastodon",
      iconUrl,
    });
  });

  it.each(["network", "json"])(
    "falls back after a meta %s error",
    async (failure) => {
      jest.mocked(fetch).mockImplementation(async (input) => {
        if (String(input).endsWith("/api/meta")) {
          if (failure === "network") throw new Error("Network error");
          return {
            ok: true,
            json: async () => {
              throw new SyntaxError("Invalid JSON");
            },
          } as unknown as Response;
        }
        return {
          ok: true,
          json: async () => ({
            name: "Mastodon",
            thumbnail: { url: "icon.png" },
          }),
        } as Response;
      });
      const hook = await renderHook(() => useServers(null));
      await act(async () => hook.current.add(first));
      expect(hook.current.servers.get(first)?.name).toBe("Mastodon");
    }
  );

  it("does not save a server when both endpoints fail", async () => {
    jest
      .mocked(fetch)
      .mockResolvedValue({ ok: false, status: 503 } as Response);
    const hook = await renderHook(() => useServers(null));
    await act(async () => {
      await expect(hook.current.add(first)).rejects.toThrow("503");
    });
    expect(storage.save).not.toHaveBeenCalled();
    expect(hook.current.servers.size).toBe(0);
  });

  it("waits for stored servers before resolving a lazy initial URL", async () => {
    const loaded = deferred<ServerConfig[]>();
    jest.mocked(storage.getAllDataForKey).mockReturnValue(loaded.promise);
    const initialURL = jest.fn(
      () => `https://${second}/notes/123?from=push#reply`
    );
    const hook = await renderHook(() => useServers(initialURL));
    expect(hook.current.loading).toBe(true);
    expect(initialURL).not.toHaveBeenCalled();
    await act(async () =>
      loaded.resolve([server(first, 200), server(second, 100)])
    );
    expect(initialURL).toHaveBeenCalledTimes(1);
    expect(hook.current).toMatchObject({
      loading: false,
      selected: second,
      path: "/notes/123",
    });
  });

  it("has no selection for an empty store and otherwise selects the most recent server", async () => {
    const empty = await renderHook(() => useServers(null));
    expect(empty.current).toMatchObject({
      loading: false,
      selected: null,
      path: "/",
    });
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const populated = await renderHook(() => useServers(null));
    expect(populated.current.selected).toBe(second);
  });

  it("adds metadata and default settings, persists them and selects the new server", async () => {
    const hook = await renderHook(() => useServers(null));
    await act(async () => hook.current.add(first));
    expect(fetch).toHaveBeenCalledWith(
      `https://${first}/api/meta`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ detail: false }),
      })
    );
    expect(fetch).not.toHaveBeenCalledWith(`https://${first}/api/v2/instance`);
    const added = hook.current.servers.get(first);
    expect(added).toEqual({
      domain: first,
      name: `Updated ${first}`,
      iconUrl: `https://${first}/new.png`,
      lastUsedAt: 5000,
      userScripts: [],
    });
    expect(storage.save).toHaveBeenCalledWith({
      key: "servers",
      id: first,
      data: added,
    });
    expect(hook.current).toMatchObject({ selected: first, path: "/" });
  });

  it("persists selection recency but ignores selection and updates for unknown servers", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const hook = await renderHook(() => useServers(null));
    jest.mocked(storage.save).mockClear();
    await act(async () => {
      expect(hook.current.select("unknown.example")).toBe(false);
      await hook.current.update(
        "unknown.example",
        server("unknown.example", 1)
      );
    });
    expect(storage.save).not.toHaveBeenCalled();
    expect(hook.current.selected).toBe(second);
    await act(async () => {
      expect(hook.current.select(first)).toBe(true);
    });
    expect(hook.current.selected).toBe(first);
    expect(hook.current.servers.get(first)?.lastUsedAt).toBe(5000);
    expect(storage.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: first,
        data: expect.objectContaining({ lastUsedAt: 5000 }),
      })
    );
  });

  it("can switch servers without changing persisted recency", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const hook = await renderHook(() =>
      useServers(null, { updateLastUsedAt: false })
    );
    jest.mocked(storage.save).mockClear();
    await act(async () => {
      hook.current.select(first);
      hook.current.setThemeCache(first, {
        foreground: "#fff",
        background: "#000",
      });
    });
    await act(async () => void hook.current.select(second));
    expect(hook.current.selected).toBe(second);
    expect(hook.current.servers.get(first)?.lastUsedAt).toBe(100);
    expect(hook.current.servers.get(second)?.lastUsedAt).toBe(200);
    for (const [saved] of jest.mocked(storage.save).mock.calls) {
      expect(saved.data.lastUsedAt).toBe(saved.id === first ? 100 : 200);
    }
  });

  it("retains user settings when refreshing server metadata", async () => {
    const scripts = [{ content: "custom();", enabled: false }];
    const themeCache = { foreground: "#fff", background: "#000" };
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([
        { ...server(first, 100), userScripts: scripts, themeCache },
      ]);
    const hook = await renderHook(() => useServers(null));
    expect(hook.current.servers.get(first)).toEqual({
      ...server(first, 100),
      name: `Updated ${first}`,
      iconUrl: `https://${first}/new.png`,
      userScripts: scripts,
      themeCache,
    });
    await act(async () =>
      hook.current.update(first, {
        ...hook.current.servers.get(first)!,
        userScripts: [],
      })
    );
    expect(storage.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: first,
        data: expect.objectContaining({ userScripts: [], themeCache }),
      })
    );
  });

  it("switches only to a different registered server and carries its path", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 200), server(second, 100)]);
    const hook = await renderHook(() => useServers(null));
    await act(async () => {
      expect(hook.current.openExternal(`https://${first}/same`)).toBe(false);
      expect(hook.current.openExternal("https://other.example/outside")).toBe(
        false
      );
    });
    expect(hook.current).toMatchObject({ selected: first, path: "/" });
    await act(async () => {
      expect(
        hook.current.openExternal(`https://${second}/notes/456?query=1`)
      ).toBe(true);
    });
    expect(hook.current).toMatchObject({
      selected: second,
      path: "/notes/456",
    });
  });

  it("keeps the initial path when the already selected server is selected again", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const initialURL = () => `https://${second}/my/notifications`;
    const hook = await renderHook(() => useServers(initialURL));
    expect(hook.current).toMatchObject({
      selected: second,
      path: "/my/notifications",
    });
    await act(async () => {
      expect(hook.current.select(second)).toBe(false);
    });
    expect(hook.current).toMatchObject({
      selected: second,
      path: "/my/notifications",
    });
  });

  it("removes the selected server, falls back to the most recent remaining server, then clears selection", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const hook = await renderHook(() => useServers(null));
    await act(async () => hook.current.remove(second));
    expect(storage.remove).toHaveBeenCalledWith({ key: "servers", id: second });
    expect(hook.current.servers.has(second)).toBe(false);
    expect(hook.current).toMatchObject({ selected: first, path: "/" });
    await act(async () => hook.current.remove(first));
    expect(hook.current).toMatchObject({ selected: null, path: "/" });
    expect(hook.current.servers.size).toBe(0);
  });
});

describe("derived selection and deferred theme cache", () => {
  it("exposes the selected server and follows selection changes", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 100), server(second, 200)]);
    const hook = await renderHook(() => useServers(null));
    expect(hook.current.selectedServer).toMatchObject({ domain: second });
    await act(async () => void hook.current.select(first));
    expect(hook.current.selectedServer).toMatchObject({ domain: first });
    await act(async () => hook.current.remove(first));
    expect(hook.current.selectedServer?.domain).toBe(second);
    await act(async () => hook.current.remove(second));
    expect(hook.current.selectedServer).toBeNull();
  });

  it("keeps theme cache in memory and writes it when the server switches", async () => {
    jest
      .mocked(storage.getAllDataForKey)
      .mockResolvedValue([server(first, 200), server(second, 100)]);
    const hook = await renderHook(() => useServers(null));
    jest.mocked(storage.save).mockClear();
    const theme = { foreground: "#fff", background: "#000" };
    await act(async () => hook.current.setThemeCache(first, theme));
    expect(hook.current.servers.get(first)?.themeCache).toEqual(theme);
    expect(storage.save).not.toHaveBeenCalled();
    await act(async () => void hook.current.select(second));
    expect(storage.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: first,
        data: expect.objectContaining({ themeCache: theme }),
      })
    );
  });
});
