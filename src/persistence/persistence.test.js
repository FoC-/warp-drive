import { describe, expect, it } from "vitest";
import { MAX_ENCODED_LENGTH, decodeState, encodeState } from "./codec.js";
import { MAX_STORED_LENGTH, createStorage } from "./storage.js";
import { buildShareUrl, readShareHash } from "./share.js";
import { isWorkspaceState } from "./validate.js";

const state = {
  blocks: { languageVersion: 0, blocks: [{ type: "out_final", x: 1, y: 2, inputs: {} }] },
};

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
};

describe("codec", () => {
  it("round-trips a state", async () => {
    expect(await decodeState(await encodeState(state))).toEqual(state);
  });

  it("produces URL-safe text and compresses repetitive data", async () => {
    const big = { blocks: { blocks: Array.from({ length: 200 }, () => ({ type: "val_number" })) } };
    const encoded = await encodeState(big);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded.length).toBeLessThan(JSON.stringify(big).length / 4);
  });

  it("rejects garbage, truncated data and oversize input", async () => {
    await expect(decodeState("")).rejects.toThrow();
    await expect(decodeState("%%%not base64%%%")).rejects.toThrow();
    await expect(decodeState("AAAA")).rejects.toThrow(/corrupt/);
    const good = await encodeState(state);
    await expect(decodeState(good.slice(0, Math.floor(good.length / 2)))).rejects.toThrow();
    await expect(decodeState("a".repeat(MAX_ENCODED_LENGTH + 1))).rejects.toThrow(/too large/);
  });

  it("refuses decompression bombs", async () => {
    const bomb = await encodeState({ x: "a".repeat(3_000_000) });
    await expect(decodeState(bomb)).rejects.toThrow(/too large/);
  });
});

describe("share links", () => {
  it("round-trips through a URL hash", async () => {
    const url = await buildShareUrl("http://x/app", state);
    expect(url.startsWith("http://x/app#s=")).toBe(true);
    expect(await readShareHash(url.slice(url.indexOf("#")))).toEqual({ ok: true, state, hasRaw: false });
  });

  it("ignores unrelated hashes and reports bad ones", async () => {
    expect(await readShareHash("")).toBeNull();
    expect(await readShareHash("#other")).toBeNull();
    expect(await readShareHash("#s=garbage!")).toMatchObject({ ok: false });
    const notWorkspace = await encodeState({ hello: 1 });
    expect(await readShareHash(`#s=${notWorkspace}`)).toMatchObject({ ok: false });
  });
});

describe("storage", () => {
  it("saves and loads", () => {
    const s = createStorage(fakeStorage());
    expect(s.load()).toBeNull();
    expect(s.save(state)).toEqual({ ok: true });
    expect(s.load()).toEqual({ ok: true, state, hasRaw: false });
  });

  it("reports corrupt, wrong-shaped and oversized data instead of throwing", () => {
    const key = "k";
    expect(createStorage(fakeStorage({ k: "{not json" }), key).load()).toMatchObject({ ok: false });
    expect(createStorage(fakeStorage({ k: '{"a":1}' }), key).load()).toMatchObject({ ok: false });
    expect(createStorage(fakeStorage({ k: "x".repeat(MAX_STORED_LENGTH + 1) }), key).load()).toMatchObject({
      ok: false,
    });
  });

  it("survives a storage that throws (quota, privacy mode)", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const s = createStorage(broken);
    expect(s.save(state)).toMatchObject({ ok: false });
    expect(s.load()).toMatchObject({ ok: false });
    expect(() => s.clear()).not.toThrow();
  });

  it("clear forgets the save", () => {
    const s = createStorage(fakeStorage());
    s.save(state);
    s.clear();
    expect(s.load()).toBeNull();
  });
});

describe("isWorkspaceState", () => {
  it("accepts the Blockly format only", () => {
    expect(isWorkspaceState(state)).toBe(true);
    for (const bad of [null, 1, "x", {}, { blocks: {} }, { blocks: { blocks: "no" } }]) {
      expect(isWorkspaceState(bad)).toBe(false);
    }
  });
});
