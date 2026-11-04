import * as model from "./src/model.js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = (
  await readFile(new URL("./src/main.js", import.meta.url), "utf8")
)
  .replace(/import \{[\s\S]*?\} from "\.\/model\.js";/, "")
  .replace('import "./style.css";', "");

function openShare(text, loggedIn = true) {
  const elements = new Map();
  const element = (selector) => {
    if (!elements.has(selector))
      elements.set(selector, {
        value: "",
        content: "",
        innerHTML: "",
        addEventListener() {},
        append() {},
        remove() {},
      });
    return elements.get(selector);
  };
  const stored = new Map();
  if (loggedIn)
    stored.set("account", JSON.stringify({ name: "demo", username: "demo" }));
  const location = {
    pathname: "/share",
    search: `?text=${encodeURIComponent(text)}`,
  };
  runInNewContext(source, {
    ...model,
    h: model.escapeHtml,
    __DEMO_CONFIG__: { username: "demo", password: "demo" },
    document: {
      querySelector: element,
      querySelectorAll: () => [],
      createElement: () => element("created"),
      documentElement: { dataset: {} },
      head: element("head"),
      body: element("body"),
    },
    localStorage: {
      getItem: (key) => stored.get(key),
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
    indexedDB: { open: () => ({}) },
    window: { addEventListener() {} },
    location,
    history: {
      replaceState: (_state, _title, path) => {
        location.pathname = path;
        location.search = "";
      },
    },
    URLSearchParams,
    FormData: class {
      get() {
        return "demo";
      }
    },
    FileReader: class {
      readAsDataURL() {
        this.result = "data:image/png;base64,demo";
        this.onload();
      }
    },
    structuredClone,
    setTimeout: () => 0,
    clearTimeout() {},
  });
  return { element, location, stored };
}

test("共有本文を安全にフォームへ表示し、タイムラインは表示しない", () => {
  const { element } = openShare("hello\n</textarea><script>alert(1)</script>");
  const html = element("#app").innerHTML;
  assert.match(html, /<h1>Share<\/h1>/);
  assert.match(html, /hello\n&lt;\/textarea&gt;&lt;script&gt;/);
  assert.match(html, /data-testid="post-form-text"/);
  assert.doesNotMatch(html, /aria-label="Notes"/);
});

test("ログイン後も共有URLと本文を維持する", () => {
  const { element, location } = openShare("shared text", false);
  element("#login-form").onsubmit({ preventDefault() {}, currentTarget: {} });
  assert.equal(location.pathname, "/share");
  assert.match(element("#app").innerHTML, />shared text<\/textarea>/);
});

test("画像ペーストから画像のみを投稿でき、投稿後はホームに戻る", () => {
  const { element, location, stored } = openShare("");
  let prevented = false;
  element("#note-text").onpaste({
    clipboardData: { files: [{ type: "image/png", size: 10 }] },
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.match(element("#attachment").innerHTML, /data:image\/png;base64,demo/);
  element("#compose").onsubmit({ preventDefault() {} });
  const note = JSON.parse(stored.get(model.STATE_KEY)).notes[0];
  assert.equal(note.image, "data:image/png;base64,demo");
  assert.equal(note.text, "");
  assert.equal(location.pathname, "/");
});

test("通常のテキストペーストは妨げない", () => {
  const { element } = openShare("");
  element("#note-text").onpaste({
    clipboardData: { files: [] },
    preventDefault() {
      assert.fail("Text paste must retain browser defaults");
    },
  });
});
