import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";

test("開発サーバーはPskeyの固定APIとSPAの直リンクに応答する", async () => {
  const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
  await server.listen();
  try {
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    const metadata = await fetch(`${origin}/api/meta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detail: false }),
    });
    assert.equal(metadata.status, 200);
    const meta = await metadata.json();
    assert.equal(meta.name, "Pskey Demo");
    assert.equal(meta.iconUrl, "https://pskey-demo.fuwa.dev/icon.svg");
    const key = Buffer.from(meta.swPublickey, "base64url");
    assert.equal(key.length, 65);
    assert.equal(key[0], 4);
    assert.deepEqual(await (await fetch(`${origin}/api/emojis?`)).json(), {
      emojis: [],
    });
    for (const path of ["register", "unregister"]) {
      const response = await fetch(`${origin}/api/sw/${path}`, {
        method: "POST",
        body: JSON.stringify({
          i: "pskey-demo-token",
          endpoint: "https://example.invalid/push/demo",
        }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {});
    }
    const page = await fetch(`${origin}/my/notifications`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Mock server/);
  } finally {
    await server.close();
  }
});
