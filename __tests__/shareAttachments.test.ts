import { pasteSharedFilesScript } from "../src/shareAttachments";
import { describe, expect, it, jest } from "@jest/globals";
import { runInNewContext } from "node:vm";

const files = [
  {
    path: "/__pskey_share/session/0",
    name: "photo.png",
    mimeType: "image/png",
  },
  {
    path: "/__pskey_share/session/1",
    name: "other.jpg",
    mimeType: "image/jpeg",
  },
];

async function runPaste(
  options: { noTextarea?: boolean; status?: number } = {}
) {
  const messages: { type: string; value?: unknown }[] = [];
  const fetch = jest.fn(async (_url: string, _options: unknown) => ({
    ok: !options.status,
    status: options.status ?? 200,
    blob: async () => ({ size: 123, type: "image/png" }),
  }));
  const dispatchEvent = jest.fn();
  let complete!: () => void;
  const done = new Promise<void>((resolve) => {
    complete = resolve;
  });
  runInNewContext(pasteSharedFilesScript(files), {
    URL,
    location: { origin: "https://selected.example" },
    fetch,
    console: { log: jest.fn() },
    document: {
      querySelector: () => (options.noTextarea ? null : { dispatchEvent }),
    },
    File: class {
      constructor(
        public parts: unknown[],
        public name: string,
        public options: unknown
      ) {}
    },
    DataTransfer: class {
      files: unknown[] = [];
      items = { add: (file: unknown) => this.files.push(file) };
    },
    ClipboardEvent: class {
      constructor(
        public type: string,
        public options: unknown
      ) {}
    },
    window: {
      ReactNativeWebView: {
        postMessage: (message: string) => {
          const parsed = JSON.parse(message);
          messages.push(parsed);
          if (parsed.type === "shareAttachmentDone") complete();
        },
      },
    },
  });
  await done;
  return { fetch, dispatchEvent, messages };
}

describe("shared attachment paste script", () => {
  it("fetches binary files on the current origin and dispatches one file paste", async () => {
    const result = await runPaste();
    expect(result.fetch).toHaveBeenNthCalledWith(
      1,
      "https://selected.example/__pskey_share/session/0",
      { credentials: "omit", cache: "no-store" }
    );
    expect(result.fetch).toHaveBeenCalledTimes(2);
    expect(result.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(result.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "paste",
        options: expect.objectContaining({
          bubbles: true,
          cancelable: true,
          clipboardData: expect.objectContaining({
            files: [
              expect.objectContaining({ name: "photo.png" }),
              expect.objectContaining({ name: "other.jpg" }),
            ],
          }),
        }),
      })
    );
  });

  it("reports a missing form and completes without fetching", async () => {
    const result = await runPaste({ noTextarea: true });
    expect(result.fetch).not.toHaveBeenCalled();
    expect(result.messages).toContainEqual({
      type: "shareAttachmentDone",
      value: "Error: Post textarea not found",
    });
    expect(result.messages[result.messages.length - 1]?.type).toBe(
      "shareAttachmentDone"
    );
  });

  it("reports a failed fetch without dispatching a partial paste", async () => {
    const result = await runPaste({ status: 403 });
    expect(result.dispatchEvent).not.toHaveBeenCalled();
    expect(result.messages).toContainEqual({
      type: "shareAttachmentDone",
      value: "Error: Shared file fetch failed: 403",
    });
    expect(result.messages[result.messages.length - 1]?.type).toBe(
      "shareAttachmentDone"
    );
  });
});
