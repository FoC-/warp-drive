import { describe, expect, it } from "vitest";
import { buildFragmentSource, mapErrorLines, USER_CODE_LINE_OFFSET } from "./template.js";

const USER = "void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }";

describe("buildFragmentSource", () => {
  const src = buildFragmentSource(`\n  ${USER}\n\n`);

  it("starts with the version directive (must be the first line)", () => {
    expect(src.startsWith("#version 300 es\n")).toBe(true);
  });

  it("declares the Shadertoy uniforms", () => {
    expect(src).toContain("uniform float iTime;");
    expect(src).toContain("uniform vec3 iResolution;");
    expect(src).toContain("uniform vec4 iMouse;");
  });

  it("includes user code once, before the main() wrapper", () => {
    expect(src.split(USER).length).toBe(2);
    expect(src.indexOf(USER)).toBeLessThan(src.indexOf("void main()"));
    expect(src).toContain("mainImage(fragColor, gl_FragCoord.xy);");
  });

  it("reports the line where user code begins", () => {
    const line = src.split("\n").findIndex((l) => l === USER) + 1;
    expect(line).toBe(USER_CODE_LINE_OFFSET + 1);
  });
});

describe("mapErrorLines", () => {
  const log = (line) => `ERROR: 0:${line}: 'nope' : undeclared identifier\n`;

  it("maps template line numbers to lines within the user's code", () => {
    // user code starts on template line OFFSET + 1
    expect(mapErrorLines(log(USER_CODE_LINE_OFFSET + 1))).toBe("ERROR: line 1: 'nope' : undeclared identifier\n");
    expect(mapErrorLines(log(USER_CODE_LINE_OFFSET + 5))).toContain("ERROR: line 5:");
  });

  it("maps every error and warning in a multi-line log", () => {
    const text = `${log(USER_CODE_LINE_OFFSET + 2)}WARNING: 0:${USER_CODE_LINE_OFFSET + 3}: careful\n`;
    expect(mapErrorLines(text)).toBe("ERROR: line 2: 'nope' : undeclared identifier\nWARNING: line 3: careful\n");
  });

  it("leaves errors inside the template header untouched", () => {
    expect(mapErrorLines(log(2))).toBe(log(2));
  });
});

describe("sound uniform", () => {
  const SOUND = "void mainImage(out vec4 c, in vec2 p) { c = vec4(iAudio.y); }";

  it("is declared only when the program reads iAudio", () => {
    expect(buildFragmentSource(USER)).not.toContain("iAudio");
    expect(buildFragmentSource(SOUND)).toContain("uniform vec4 iAudio;");
  });

  it("does not shift the line numbers, so error lines still map back", () => {
    const quiet = buildFragmentSource(USER).split("\n");
    const loud = buildFragmentSource(SOUND).split("\n");
    expect(loud.findIndex((l) => l.startsWith("void mainImage"))).toBe(
      quiet.findIndex((l) => l.startsWith("void mainImage"))
    );
    expect(loud.findIndex((l) => l.startsWith("void mainImage")) + 1).toBe(USER_CODE_LINE_OFFSET + 1);
  });

  it("does not declare it twice when raw code already does", () => {
    const own = `uniform vec4 iAudio;\n${SOUND}`;
    expect(buildFragmentSource(own).match(/uniform vec4 iAudio;/g)).toHaveLength(1);
  });
});
