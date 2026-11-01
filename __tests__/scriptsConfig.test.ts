import {
  ScriptsList,
  parseScripts,
  serializeScripts,
} from "../src/scriptsConfig";
import { describe, expect, it } from "@jest/globals";

describe("script storage format", () => {
  it("reads a saved mixed enabled/disabled script list", () => {
    const saved = `console.log("enabled");
/* === MANAGED BY PSKEY === */
/* DISABLED BY PSKEY */
/*
/[1]* comment *[1]/
const escaped = "/[2]* nested *[2]/";
*/`;

    expect(parseScripts(saved)).toEqual([
      { content: 'console.log("enabled");', enabled: true },
      {
        content: '/* comment */\nconst escaped = "/[1]* nested *[1]/";',
        enabled: false,
      },
    ]);
  });

  it("writes disabled scripts in the existing escaped storage format", () => {
    expect(
      serializeScripts([
        {
          content: "/* comment */\n/[1]* already escaped *[1]/",
          enabled: false,
        },
      ])
    ).toBe(
      "/* DISABLED BY PSKEY */\n/*\n/[1]* comment *[1]/\n/[2]* already escaped *[2]/\n*/"
    );
  });

  it.each([
    "const value = 1;\nconsole.log(value);",
    '/* block */\nconst url = "https://example.test"; // line comment',
    "/[1]* one *[1]/\n/[2]* two *[2]/\n/[10]* ten *[10]/",
    "const text = '日本語 😀';",
    'const marker = "/* === MANAGED BY PSKEY === */";',
  ])("preserves content and flags through repeated saves: %s", (content) => {
    let scripts: ScriptsList = [
      { content: "before();", enabled: true },
      { content, enabled: false },
      { content: "after();", enabled: true },
    ];
    const original = scripts;
    for (let i = 0; i < 3; i++) {
      scripts = parseScripts(serializeScripts(scripts));
      expect(scripts).toEqual(original);
    }
    scripts[1] = { ...scripts[1], enabled: true };
    expect(parseScripts(serializeScripts(scripts))).toEqual(scripts);
  });

  it("treats blank storage as an empty list", () => {
    expect(parseScripts(" \n\t ")).toEqual([]);
    expect(serializeScripts([])).toBe("");
  });
});
