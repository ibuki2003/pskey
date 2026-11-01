import { opaqueBackground } from "@/theme";
import { describe, expect, it } from "@jest/globals";

describe("native theme background", () => {
  it.each([
    ["rgba(18, 52, 86, 0.5)", "rgb(18, 52, 86)"],
    ["#12345680", "rgb(18, 52, 86)"],
    ["#abcd", "rgb(170, 187, 204)"],
    ["rgba(18, 52, 86, 0)", "rgb(18, 52, 86)"],
    ["transparent", "rgb(0, 0, 0)"],
  ])(
    "removes transparency from %s without changing its RGB channels",
    (input, expected) => {
      expect(opaqueBackground(input)).toBe(expected);
    }
  );

  it.each(["#123456", "#fff", "rgb(18, 52, 86)", "white", "black"])(
    "preserves the opaque color %s",
    (background) => {
      expect(opaqueBackground(background)).toBe(background);
    }
  );
});
