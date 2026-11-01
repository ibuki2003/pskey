import { composeNotification } from "../src/misskeyNotifications";
import { describe, expect, it, jest } from "@jest/globals";

jest.mock("../src/i18n", () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));

const domain = "social.example";
const user = { username: "alice", name: null, avatarUrl: "https://img.test/a" };
const wrap = (body: object) => ({
  type: "notification",
  body: { id: "notification-1", ...body },
});
const reaction = (emoji: string) =>
  composeNotification(
    domain,
    wrap({ type: "reaction", reaction: emoji, user, note: { text: null } })
  );

describe("Misskey notification interpretation", () => {
  it.each([null, 42, {}, { type: "notification", body: { type: "follow" } }])(
    "keeps unsupported payloads available for diagnosis: %j",
    (payload) => {
      expect(composeNotification(domain, payload)?.body).toBe(
        JSON.stringify(payload)
      );
    }
  );

  it("preserves an unknown notification type and its original payload", () => {
    const body = { id: "new-1", type: "futureType", extra: { value: 1 } };
    expect(composeNotification(domain, wrap(body))).toEqual({
      title: "futureType",
      body: JSON.stringify(body),
    });
  });

  it.each([
    [":wave:", domain],
    [":wave@.:", domain],
    [":wave@:", domain],
    [":wave@remote.example:", "remote.example"],
  ])("resolves custom emoji %s against the correct server", (emoji, host) => {
    const badge = new URL(reaction(emoji)!.badgeUrl!);
    expect(badge.hostname).toBe(host);
    expect(badge.searchParams.get("url")).toBe(
      `https://${host}/emoji/wave.webp`
    );
  });

  it.each([
    ["❤️", "2764"],
    ["😀", "1f600"],
    ["👩‍💻", "1f469-200d-1f4bb"],
    ["🏳️‍🌈", "1f3f3-fe0f-200d-1f308"],
  ])(
    "uses Unicode code points and the appropriate variation selector: %s",
    (emoji, filename) => {
      expect(reaction(emoji)?.badgeUrl).toBe(
        `https://${domain}/twemoji-badge/${filename}.png`
      );
    }
  );

  it("does not construct a badge URL from a malformed remote emoji", () => {
    expect(reaction(":wave@one@two:")?.badgeUrl).toBeUndefined();
  });

  it("falls back to the username and an empty body for textless notes", () => {
    expect(reaction("😀")).toMatchObject({
      title: "😀 alice",
      body: "",
      iconUrl: user.avatarUrl,
    });
  });

  it.each([
    "reaction",
    "reply",
    "renote",
    "quote",
    "mention",
    "follow",
    "followRequestAccepted",
    "receiveFollowRequest",
  ])(
    "normalizes an absent avatar to an optional native image for %s",
    (type) => {
      const notification = composeNotification(
        domain,
        wrap({
          type,
          reaction: "😀",
          user: { ...user, avatarUrl: null },
          note: { text: "note" },
        })
      );
      expect(notification).toHaveProperty("iconUrl", undefined);
    }
  );

  it.each([
    [{ header: "heading", body: "details" }, "heading", "details"],
    [{ body: "details" }, "details", ""],
    [{ header: "heading" }, "heading", ""],
    [{}, "", ""],
  ])(
    "keeps app notification content without duplicating its fallback: %j",
    (fields, title, body) => {
      expect(
        composeNotification(domain, wrap({ type: "app", ...fields }))
      ).toMatchObject({ title, body });
    }
  );
});
