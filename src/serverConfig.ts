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

export function useServers(initialUrl: string | null | (() => string | null)) {
  const [servers] = React.useState(() => new Map<string, ServerConfig>());
  function lastServerId() {
    if (servers.size === 0) return null;
    return Array.from(servers).reduce<[string, { lastUsedAt: number }]>(
      (a, b) => (a[1].lastUsedAt > b[1].lastUsedAt ? a : b),
      ["", { lastUsedAt: 0 }]
    )[0];
  }

  const [selected, setSelectedServer] = React.useState<string | null>(null);

  const [path, setPath] = React.useState<string>("/");

  const [loading, setLoading] = React.useState(() => {
    loadServers().then((s) => {
      // setServers(servers.map((server) => server.name));
      servers.clear();
      s.forEach((server) => servers.set(server.domain, server));

      const u = typeof initialUrl === "function" ? initialUrl() : initialUrl;
      try {
        if (!u) throw new Error("no initial url");
        const url = new URL(u);
        setSelectedServer(url.hostname);
        setPath(url.pathname);
      } catch {
        setSelectedServer(lastServerId());
        setPath("/");
      }

      setLoading(false);
    });
    return true;
  });

  const add = React.useCallback(
    async (domain: string) => {
      const server = fixServerConfig(await fetchServerInfo(domain));
      servers.set(domain, server);
      await saveServer(domain, server);
      setSelectedServer(domain);
      setPath("/");
    },
    [setSelectedServer]
  );

  const remove = React.useCallback(
    async (domain: string) => {
      servers.delete(domain);
      await removeServer(domain);
      setSelectedServer(lastServerId());
      setPath("/");
    },
    [setSelectedServer]
  );

  const update = React.useCallback(
    async (domain: string, config: ServerConfig) => {
      if (!servers.has(domain)) return;
      const n = { ...servers.get(domain)!, ...config };
      servers.set(domain, n);
      await saveServer(domain, n);
    },
    [setSelectedServer]
  );

  const select = React.useCallback(
    (domain: string) => {
      if (!servers.has(domain)) return false;
      setSelectedServer(domain);
      setPath("/");
      update(domain, { ...servers.get(domain)!, lastUsedAt: Date.now() });
      return true;
    },
    [setSelectedServer, update]
  );

  // return false if hostname is not in servers or selected (for external links)
  const openExternal = (url: string) => {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return false;
    }
    if (servers.has(u.hostname) && selected !== u.hostname) {
      select(u.hostname);
      setPath(u.pathname);
      return true;
    }
    return false;
  };

  React.useEffect(() => {
    // refetch server info
    if (selected === null || !servers.has(selected)) return;
    fetchServerInfo(selected).then((info) => {
      update(selected, {
        ...servers.get(selected)!,
        ...info,
      });
    });
  }, [selected]);

  return {
    servers,
    loading,
    selected,
    path,
    add,
    remove,
    update,
    select,
    openExternal,
  };
}
