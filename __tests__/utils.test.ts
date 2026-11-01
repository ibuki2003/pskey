import { normalizeServerURL } from "../src/utils";
import { describe, expect, it } from "@jest/globals";

describe("normalizeServerURL", () => {
  it.each([
    [" example.test ", "example.test"],
    ["https://example.test/", "example.test"],
    ["http://example.test", "example.test"],
    ["@alice@example.test", "example.test"],
    ["alice@example.test", "example.test"],
    ["@example.test", "example.test"],
  ])("normalizes %s without retaining account or scheme", (input, domain) => {
    expect(normalizeServerURL(input)).toBe(domain);
  });

  it.each([
    "",
    "https://",
    "https://example.test/path",
    "example.test?query=1",
    "example.test#fragment",
    "example.test:3000",
    "ftp://example.test",
    "example .test",
  ])("rejects input outside the supported server notation: %s", (input) => {
    expect(() => normalizeServerURL(input)).toThrow("Invalid server URL");
  });
});
