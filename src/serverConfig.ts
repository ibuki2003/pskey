import React from "react";
import "react-native-url-polyfill/auto";
import { ScriptsList } from "./scriptsConfig";
import { MKTheme } from "./theme";
import storage from "@/storage";

export interface ServerConfig {
  // meta
  domain: string;
  name: string;
  iconUrl: string;
  lastUsedAt: number; // timestamp

  userScripts: ScriptsList;
  themeCache?: MKTheme;
}

type MisskeyMeta = {
  name: string;
  iconUrl: string;
};

type MastodonInstance = {
  name: string;
  icon?: { src?: string | null } | { src?: string | null }[] | null;
  thumbnail?: { url?: string | null } | null;
};

const SERVERS_KEY = "servers";

// "migration"
function fixServerConfig(serverConfig: Partial<ServerConfig>): ServerConfig {
  // create new members

  serverConfig.lastUsedAt ??= Date.now();

  if (!("userScripts" in serverConfig)) {
    serverConfig.userScripts = [];
  }

  // userScripts may be string[]
  serverConfig.userScripts = serverConfig
    .userScripts!.filter(Boolean)
    .map((script) =>
      typeof script === "string"
        ? {
            content: script,
            enabled: true,
          }
        : script
    );

  return serverConfig as ServerConfig;
}

async function loadServers(): Promise<ServerConfig[]> {
  return (await storage.getAllDataForKey(SERVERS_KEY)).map(fixServerConfig);
}

async function fetchServerInfo(domain: string) {
  let metadata: MisskeyMeta;
  try {
    const response = await fetch(`https://${domain}/api/meta`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ detail: false }),
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch server metadata: ${response.status}`);
    }
    metadata = (await response.json()) as MisskeyMeta;
  } catch {
    const response = await fetch(`https://${domain}/api/v2/instance`);
    if (!response.ok) {
      throw new Error(`Failed to fetch server instance: ${response.status}`);
    }
    const instance = (await response.json()) as MastodonInstance;
    metadata = {
      name: instance.name,
      iconUrl:
        (Array.isArray(instance.icon)
          ? instance.icon.find((icon) => icon.src != null)?.src
          : instance.icon?.src) ??
        instance.thumbnail?.url ??
        "",
    };
  }

  return {
    domain,
    name: metadata.name,
    iconUrl: metadata.iconUrl,
  };
}

async function saveServer(domain: string, server: ServerConfig) {
  await storage.save({
    key: SERVERS_KEY,
    id: domain,
    data: server,
  });
}

async function removeServer(domain: string) {
  await storage.remove({ key: SERVERS_KEY, id: domain });
}

interface ServersState {
  servers: ReadonlyMap<string, ServerConfig>;
  // `selected` は必ず `servers` に存在するか null
  selected: string | null;
  path: string;
  loading: boolean;
}

type ServersAction =
  | {
      type: "loaded";
      servers: ServerConfig[];
      initial: { domain: string; path: string } | null;
    }
  | { type: "added"; server: ServerConfig }
  | { type: "removed"; domain: string }
  | { type: "updated"; server: ServerConfig }
  | { type: "selected"; server: ServerConfig; path: string };

function mostRecent(servers: ReadonlyMap<string, ServerConfig>) {
  let recent: string | null = null;
  let recentAt = Number.NEGATIVE_INFINITY;
  for (const [domain, server] of servers) {
    if (server.lastUsedAt > recentAt) {
      recent = domain;
      recentAt = server.lastUsedAt;
    }
  }
  return recent;
}

function withSelected(state: ServersState, selected: string | null) {
  return { ...state, selected, path: "/" };
}

// 状態遷移はここに集約し、外部からは Action のみを受け付ける。
// Map は常に新しいインスタンスにするため、変更は必ず再レンダーされる。
function reduce(state: ServersState, action: ServersAction): ServersState {
  switch (action.type) {
    case "loaded": {
      const servers = new Map(action.servers.map((s) => [s.domain, s]));
      const initial = action.initial;
      if (initial && servers.has(initial.domain)) {
        return {
          servers,
          selected: initial.domain,
          path: initial.path,
          loading: false,
        };
      }
      return withSelected(
        { servers, loading: false, selected: null, path: "/" },
        mostRecent(servers)
      );
    }
    case "added": {
      const servers = new Map(state.servers).set(
        action.server.domain,
        action.server
      );
      return withSelected({ ...state, servers }, action.server.domain);
    }
    case "removed": {
      if (!state.servers.has(action.domain)) return state;
      const servers = new Map(state.servers);
      servers.delete(action.domain);
      const selected =
        state.selected === action.domain ? mostRecent(servers) : state.selected;
      return withSelected({ ...state, servers }, selected);
    }
    case "updated": {
      if (!state.servers.has(action.server.domain)) return state;
      const servers = new Map(state.servers).set(
        action.server.domain,
        action.server
      );
      return { ...state, servers };
    }
    case "selected": {
      if (!state.servers.has(action.server.domain)) return state;
      const servers = new Map(state.servers).set(
        action.server.domain,
        action.server
      );
      return {
        ...state,
        servers,
        selected: action.server.domain,
        path: action.path,
      };
    }
  }
}

export function useServers(
  initialUrl: string | null | (() => string | null),
  { updateLastUsedAt = true }: { updateLastUsedAt?: boolean } = {}
) {
  const [state, dispatch] = React.useReducer(reduce, {
    servers: new Map<string, ServerConfig>(),
    selected: null,
    path: "/",
    loading: true,
  });

  // コールバックから最新の状態を読むための鏡
  const stateRef = React.useRef(state);
  stateRef.current = state;

  // 書き込みは直列化する。ストレージの失敗は画面に出す先が無いので logcat に残す。
  const writes = React.useRef<Promise<void>>(Promise.resolve());
  const enqueue = React.useCallback(
    (label: string, op: () => Promise<void>) => {
      const task = writes.current.then(op);
      writes.current = task.catch((e) => {
        console.error(`Failed to ${label}`, e);
      });
      return writes.current;
    },
    []
  );

  // テーマキャッシュは頻繁に変わるので、区切り(切り替え・削除・終了)でまとめて保存する
  const dirtyThemes = React.useRef(new Set<string>());
  const flushThemes = React.useCallback(() => {
    if (dirtyThemes.current.size === 0) return;
    const domains = [...dirtyThemes.current];
    dirtyThemes.current.clear();
    for (const domain of domains) {
      const server = stateRef.current.servers.get(domain);
      if (server)
        enqueue(`save server ${domain}`, () => saveServer(domain, server));
    }
  }, [enqueue]);

  // 初期化。保存済みサーバーを読み終えるまで URL は解決しない
  const initialUrlRef = React.useRef(initialUrl);
  React.useEffect(() => {
    let cancelled = false;
    loadServers().then((servers) => {
      if (cancelled) return;
      const raw =
        typeof initialUrlRef.current === "function"
          ? initialUrlRef.current()
          : initialUrlRef.current;
      let initial: { domain: string; path: string } | null = null;
      if (raw) {
        try {
          const url = new URL(raw);
          initial = { domain: url.hostname, path: url.pathname };
        } catch {
          initial = null;
        }
      }
      dispatch({ type: "loaded", servers, initial });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 選択中のサーバーのメタデータを更新する
  const selected = state.selected;
  React.useEffect(() => {
    if (selected === null) return;
    let cancelled = false;
    fetchServerInfo(selected)
      .then((info) => {
        if (cancelled) return;
        // 取得中に設定が変わっていても、ユーザー設定は最新の状態から引き継ぐ
        const current = stateRef.current.servers.get(info.domain);
        if (!current) return;
        const server = { ...current, ...info };
        dispatch({ type: "updated", server });
        return enqueue(`save server ${info.domain}`, () =>
          saveServer(info.domain, server)
        );
      })
      // 失敗したら保存済みの情報をそのまま使う
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selected, enqueue]);

  // 保留中のテーマキャッシュを終了時に書き出す
  React.useEffect(() => () => flushThemes(), [flushThemes]);

  const add = React.useCallback(
    async (domain: string) => {
      const server = fixServerConfig(await fetchServerInfo(domain));
      dispatch({ type: "added", server });
      await enqueue(`save server ${domain}`, () => saveServer(domain, server));
    },
    [enqueue]
  );

  const remove = React.useCallback(
    async (domain: string) => {
      dirtyThemes.current.delete(domain);
      dispatch({ type: "removed", domain });
      await enqueue(`remove server ${domain}`, () => removeServer(domain));
    },
    [enqueue]
  );

  const update = React.useCallback(
    async (domain: string, config: Partial<ServerConfig>) => {
      const current = stateRef.current.servers.get(domain);
      if (!current) return;
      // 明示的な設定変更は即座に保存するので、保留中のテーマキャッシュは不要になる
      dirtyThemes.current.delete(domain);
      const server: ServerConfig = { ...current, ...config, domain };
      dispatch({ type: "updated", server });
      await enqueue(`save server ${domain}`, () => saveServer(domain, server));
    },
    [enqueue]
  );

  const selectAt = React.useCallback(
    (domain: string, path: string) => {
      const current = stateRef.current.servers.get(domain);
      if (!current) return false;
      flushThemes();
      const server = updateLastUsedAt
        ? { ...current, lastUsedAt: Date.now() }
        : current;
      dispatch({ type: "selected", server, path });
      if (updateLastUsedAt)
        enqueue(`save server ${domain}`, () => saveServer(domain, server));
      return true;
    },
    [enqueue, flushThemes, updateLastUsedAt]
  );

  // 選択中のサーバーを選び直しても何も起きない。
  // 起動直後に初期 URL で決まった path を、ピッカーの再描画に伴う
  // 選択の同期で失わないようにするため。
  const select = React.useCallback(
    (domain: string) => {
      if (domain === stateRef.current.selected) return false;
      return selectAt(domain, "/");
    },
    [selectAt]
  );

  const openExternal = React.useCallback(
    (url: string) => {
      let target: URL;
      try {
        target = new URL(url);
      } catch {
        return false;
      }
      if (target.hostname === stateRef.current.selected) return false;
      return selectAt(target.hostname, target.pathname);
    },
    [selectAt]
  );

  const setThemeCache = React.useCallback((domain: string, theme: MKTheme) => {
    const current = stateRef.current.servers.get(domain);
    if (!current) return;
    const cached = current.themeCache;
    if (
      cached?.foreground === theme.foreground &&
      cached?.background === theme.background
    )
      return;
    dirtyThemes.current.add(domain);
    dispatch({ type: "updated", server: { ...current, themeCache: theme } });
  }, []);

  return {
    servers: state.servers,
    loading: state.loading,
    selected: state.selected,
    // 選択中の設定。`selected` は必ず `servers` に含まれるので null 以外は必ず存在する
    selectedServer:
      state.selected === null
        ? null
        : (state.servers.get(state.selected) ?? null),
    path: state.path,
    add,
    remove,
    update,
    select,
    openExternal,
    setThemeCache,
  };
}
