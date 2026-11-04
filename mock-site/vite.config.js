import { demoConfig, serverMetadata } from "./config.js";
import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";

function mockApi(config) {
  const metadata = JSON.stringify(serverMetadata(config));
  const middleware = (req, res, next) => {
    const path = new URL(req.url, "http://localhost").pathname;
    const files = {
      "/api/emojis": "./public/mock-api/emojis.json",
    };
    if (path === "/api/meta") {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(metadata);
    } else if (files[path]) {
      res.setHeader("Content-Type", "application/json");
      res.end(readFileSync(new URL(files[path], import.meta.url)));
    } else if (["/api/sw/register", "/api/sw/unregister"].includes(path)) {
      res.setHeader("Content-Type", "application/json");
      res.end("{}");
    } else {
      next();
    }
  };
  return {
    name: "pskey-mock-api",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "mock-api/meta.json",
        source: metadata,
      });
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  const config = demoConfig(loadEnv(mode, import.meta.dirname, "VITE_DEMO_"));
  return {
    define: { __DEMO_CONFIG__: JSON.stringify(config) },
    plugins: [mockApi(config)],
  };
});
