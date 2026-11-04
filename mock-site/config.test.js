import { demoConfig, serverMetadata } from "./config.js";
import assert from "node:assert/strict";
import { test } from "node:test";

test("公開originから絶対URLのアイコンを生成する", () => {
  const config = demoConfig();
  assert.equal(
    serverMetadata(config).iconUrl,
    "https://pskey-demo.fuwa.dev/icon.svg"
  );
  assert.equal(config.username, "reviewer");
  assert.equal(config.password, "demo");
});

test("環境変数で公開設定を上書きする", () => {
  const config = demoConfig({
    VITE_DEMO_ORIGIN: "https://demo.example.org/",
    VITE_DEMO_USERNAME: "tester",
    VITE_DEMO_PASSWORD: "test-password",
    VITE_DEMO_VAPID_PUBLIC_KEY: "test-public-key",
  });
  assert.equal(
    serverMetadata(config).iconUrl,
    "https://demo.example.org/icon.svg"
  );
  assert.equal(serverMetadata(config).swPublickey, "test-public-key");
  assert.equal(config.username, "tester");
  assert.equal(config.password, "test-password");
});
