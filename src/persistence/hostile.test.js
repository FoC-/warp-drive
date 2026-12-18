import { describe, expect, it } from "vitest";
import { MAX_DECODED_BYTES, MAX_ENCODED_LENGTH, decodeState, encodeState } from "./codec.js";
import { readShareHash } from "./share.js";
import { createStorage } from "./storage.js";
import { MAX_BLOCKS, MAX_DEPTH, containsRawGlsl, isWorkspaceState, validateWorkspaceState } from "./validate.js";

const ws = (blocks) => ({ blocks: { languageVersion: 0, blocks } });
/** A chain of value inputs `depth` blocks deep. */
const nested = (depth) => {
  let block = { type: "val_number" };
  for (let i = 1; i < depth; i++) block = { type: "math_add", inputs: { A: { block } } };
  return block;
};
/** A stack of `n` statements linked with `next`. */
const stack = (n) => {
  let block = { type: "name_set" };
  for (let i = 1; i < n; i++) block = { type: "name_set", next: { block } };
  return block;
};
const storageWith = (text) => ({ getItem: () => text, setItem() {}, removeItem() {} });

describe("validateWorkspaceState: hostile shapes", () => {
  it("rejects everything that is not { blocks: { blocks: [] } }", () => {
    const bad = [
      undefined,
      null,
      0,
      "str",
      [],
      [ws([])],
      {},
      { blocks: null },
      { blocks: [] },
      { blocks: {} },
      { blocks: { blocks: {} } },
      { blocks: { blocks: "x" } },
      { blocks: { blocks: null } },
    ];
    for (const state of bad) expect(isWorkspaceState(state), JSON.stringify(state)).toBe(false);
  });

  it("tolerates junk inside the block list without crashing", () => {
    const junk = ws([null, 1, "x", [], { inputs: 5 }, { inputs: { A: null } }, { inputs: { A: 7 } }, { next: "no" }]);
    expect(() => validateWorkspaceState(junk)).not.toThrow();
  });

  it("accepts the limits and rejects one past them", () => {
    expect(
      validateWorkspaceState(ws(Array.from({ length: MAX_BLOCKS }, () => ({ type: "val_number" }))))
    ).toMatchObject({
      ok: true,
    });
    const over = validateWorkspaceState(ws(Array.from({ length: MAX_BLOCKS + 1 }, () => ({ type: "val_number" }))));
    expect(over).toMatchObject({ ok: false });
    expect(over.error).toMatch(/too many blocks/i);

    expect(validateWorkspaceState(ws([nested(MAX_DEPTH)]))).toMatchObject({ ok: true });
    expect(validateWorkspaceState(ws([nested(MAX_DEPTH + 1)])).error).toMatch(/too deeply/i);
  });

  it("counts shadow blocks and long `next` chains", () => {
    const shadows = Array.from({ length: MAX_BLOCKS }, () => ({
      type: "math_add",
      inputs: { A: { shadow: { type: "val_number" } } },
    }));
    expect(validateWorkspaceState(ws(shadows)).ok).toBe(false); // 2 x MAX_BLOCKS blocks
    expect(validateWorkspaceState(ws([stack(MAX_BLOCKS + 5)])).ok).toBe(false);
    expect(validateWorkspaceState(ws([stack(50)])).ok).toBe(true);
  });

  it("survives absurd nesting without overflowing the stack", () => {
    const start = Date.now();
    expect(validateWorkspaceState(ws([nested(200_000)])).ok).toBe(false);
    expect(validateWorkspaceState(ws([stack(200_000)])).ok).toBe(false);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it("finds raw GLSL blocks anywhere in the tree", () => {
    expect(containsRawGlsl(ws([{ type: "out_final" }]))).toBe(false);
    expect(containsRawGlsl(ws([{ type: "raw_glsl_shader" }]))).toBe(true);
    expect(containsRawGlsl(ws([{ type: "out_final", inputs: { COLOR: { block: { type: "raw_glsl_expr" } } } }]))).toBe(
      true
    );
    expect(containsRawGlsl(ws([{ type: "out_final", next: { block: { type: "raw_glsl_shader" } } }]))).toBe(true);
    expect(containsRawGlsl("nonsense")).toBe(false);
  });
});

describe("codec: hostile input", () => {
  it("rejects non-strings, empty and non-base64 input", async () => {
    for (const bad of [undefined, null, 5, {}, "", "!!!!", "a b c", "é"])
      await expect(decodeState(bad)).rejects.toThrow();
  });

  it("rejects valid compressed data that is not JSON", async () => {
    // Compress plain text through the same pipeline: "not json {" is not parseable.
    const stream = new Blob([new TextEncoder().encode("not json {")])
      .stream()
      .pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const text = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    await expect(decodeState(text)).rejects.toThrow(/corrupt/);
  });

  it("refuses an oversized encoded string before decoding it", async () => {
    await expect(decodeState("A".repeat(MAX_ENCODED_LENGTH + 1))).rejects.toThrow(/too large/);
  });

  it("refuses a decompression bomb quickly", async () => {
    const bomb = await encodeState({ x: "a".repeat(MAX_DECODED_BYTES + 10) });
    expect(bomb.length).toBeLessThan(MAX_ENCODED_LENGTH); // small on the wire, huge when inflated
    await expect(decodeState(bomb)).rejects.toThrow(/too large/);
  });

  it("copes with JSON nested far deeper than the block limits", async () => {
    const deep = "[".repeat(100_000) + "]".repeat(100_000);
    const text = await encodeState(JSON.parse("[[1]]")); // sanity: normal data encodes
    expect(text.length).toBeGreaterThan(0);
    const bytes = new TextEncoder().encode(deep);
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    const b64 = btoa(String.fromCharCode(...packed))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    // Either decodes to something the validator rejects, or is reported as corrupt; never a crash.
    const result = await readShareHash(`#s=${b64}`);
    expect(result).toMatchObject({ ok: false });
  });
});

describe("share links and storage: hostile content", () => {
  it("reports wrong shapes and over-limit programs as errors", async () => {
    for (const state of [
      [],
      { blocks: [] },
      ws([nested(MAX_DEPTH + 5)]),
      ws(Array.from({ length: MAX_BLOCKS + 1 }, () => ({}))),
    ]) {
      const result = await readShareHash(`#s=${await encodeState(state)}`);
      expect(result).toMatchObject({ ok: false });
    }
  });

  it("flags raw GLSL in a share link so the app can ask first", async () => {
    const result = await readShareHash(`#s=${await encodeState(ws([{ type: "raw_glsl_shader" }]))}`);
    expect(result).toMatchObject({ ok: true, hasRaw: true });
  });

  it("autosave load rejects non-JSON, wrong shapes and over-limit programs", () => {
    for (const text of ["", "{", "null", "[]", '"x"', JSON.stringify(ws([nested(MAX_DEPTH + 1)]))]) {
      expect(createStorage(storageWith(text)).load(), text.slice(0, 20)).toMatchObject({ ok: false });
    }
  });
});
