import {
  createNote,
  escapeHtml,
  initialState,
  toggleReaction,
} from "./src/model.js";
import assert from "node:assert/strict";
import { test } from "node:test";

const account = { name: "reviewer", username: "reviewer" };
test("投稿を生成し、本文をトリムする", () => {
  const note = createNote(" hello ", null, account);
  assert.equal(note.text, "hello");
  assert.equal(note.username, "reviewer");
  assert.equal(note.own, true);
  assert.deepEqual(note.replies, []);
});
test("空投稿は禁止し、画像だけの投稿は許可する", () => {
  assert.throws(() => createNote("  ", null, account));
  assert.equal(createNote("", "data:image/png;base64,test", account).text, "");
});
test("リアクションは解除できる", () => {
  const note = initialState().notes[0];
  toggleReaction(note, "💚");
  assert.equal(note.reactions["💚"], true);
  toggleReaction(note, "💚");
  assert.equal(note.reactions["💚"], false);
});
test("投稿をHTMLとして解釈しない", () => {
  assert.equal(
    escapeHtml("<img src=\"x\" onerror='x'>&"),
    "&lt;img src=&quot;x&quot; onerror=&#39;x&#39;&gt;&amp;"
  );
});
