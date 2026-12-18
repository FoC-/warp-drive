/**
 * Turning a graphics-card error into something a person can act on: which block is to blame, and what
 * went wrong in plain words. Pure string logic (no WebGL, no Blockly), so it is unit-testable.
 */

/**
 * @typedef {object} ParsedError
 * @property {number} line line within the user's code (1-based), as written by `mapErrorLines`
 * @property {string} token the word the card complained about (may be empty)
 * @property {string} text the message without the "ERROR: line N:" prefix and the token
 * @property {string} raw the whole first error line
 */

/**
 * Find the first error that has a line number in the user's code. Understands the Chrome/Firefox/Safari
 * shapes `ERROR: line 3: 'oops' : undeclared identifier` (after `mapErrorLines`).
 * @param {string} log
 * @returns {ParsedError | null}
 */
export function parseGlslError(log) {
  for (const raw of String(log ?? "").split("\n")) {
    const m = /^\s*ERROR:\s*line\s+(\d+):\s*(.*)$/.exec(raw);
    if (!m) continue;
    const rest = m[2].trim();
    const quoted = /^'([^']*)'\s*:\s*(.*)$/.exec(rest);
    return {
      line: Number(m[1]),
      token: quoted ? quoted[1] : "",
      text: (quoted ? quoted[2] : rest).trim(),
      raw: raw.trim(),
    };
  }
  return null;
}

/**
 * The common error shapes, in plain language. First match wins, so the specific shapes come first.
 * @type {{ id: string, test: RegExp, say: (error: ParsedError) => string }[]}
 */
export const ERROR_SHAPES = [
  {
    id: "undeclared",
    test: /undeclared identifier|not declared|undefined (?:variable|identifier)/i,
    say: ({ token }) =>
      token
        ? `It uses a word the computer doesn't know: “${token}”. Check the spelling, or make sure it is set above.`
        : "It uses a word the computer doesn't know. Check the spelling.",
  },
  {
    id: "redefinition",
    test: /redefinition|redeclaration|already (?:been )?(?:declared|defined)/i,
    say: ({ token }) =>
      token ? `The name “${token}” was made twice. Give one of them another name.` : "A name was made twice.",
  },
  {
    id: "arguments",
    test: /wrong number of arguments|too many arguments|not enough (?:data|arguments)|no matching overloaded function|invalid (?:number of )?(?:arguments|parameters)/i,
    say: ({ token }) =>
      token && !/^(constructor|vec[234]|[bi]?vec[234]|float|int|mat[234])$/.test(token)
        ? `“${token}” got too many or too few numbers. Check how many sockets are filled.`
        : "A group of numbers (like a color or a position) got too many or too few values.",
  },
  {
    id: "type",
    test: /cannot convert|wrong operand types|no operation .* exists|type mismatch|incompatible|operands? .* (?:must|have)|cannot be (?:assigned|used)/i,
    say: () => "Two things of different kinds were mixed, like a color and a plain number. Check what is plugged in.",
  },
  {
    id: "syntax",
    test: /syntax error|unexpected|missing|expected|parse error/i,
    say: () => "The code has a typo: maybe a missing ; or a bracket that is not closed.",
  },
];

/**
 * Describe an error in kid-friendly words.
 * @param {ParsedError | null} error
 * @returns {{ shape: string, plain: string }} `shape` is the matching ERROR_SHAPES id, or "other"
 */
export function explainError(error) {
  if (!error) return { shape: "other", plain: "" };
  const haystack = `${error.token} ${error.text}`;
  for (const shape of ERROR_SHAPES) {
    if (shape.test.test(haystack) || shape.test.test(error.text)) return { shape: shape.id, plain: shape.say(error) };
  }
  return { shape: "other", plain: "The graphics card didn't like this part." };
}

/**
 * Find the block to blame for an error.
 * @param {ParsedError | null} error
 * @param {{ lineMap: (string | null)[], claims: { blockId: string, text: string }[], glsl: string }} program
 * @returns {{ blockId: string | null, lineText: string }} `lineText` is the failing GLSL line
 */
export function blameBlock(error, program) {
  if (!error) return { blockId: null, lineText: "" };
  const lines = program.glsl.trim().split("\n");
  const lineText = lines[error.line - 1] ?? "";
  const owner = program.lineMap[error.line - 1] ?? null;
  // A raw block (expression) is the likeliest culprit when its own text is on the failing line.
  const onLine = program.claims.filter((c) => lineText.includes(c.text));
  const mentioned = error.token ? onLine.filter((c) => c.text.includes(error.token)) : [];
  const pick = mentioned[0] ?? onLine[0];
  return { blockId: pick?.blockId ?? owner, lineText };
}

/**
 * Everything the UI needs after a failed compile.
 * @param {string} log the (line-mapped) error text
 * @param {{ lineMap: (string | null)[], claims: { blockId: string, text: string }[], glsl: string }} program
 * @param {(blockId: string) => { name: string, raw?: boolean } | null} [describe] the block's name for the message,
 *   and whether it holds typed code (null/absent: generic words)
 * @returns {{ blockId: string | null, friendly: string, details: string, shape: string, line: number | null }}
 */
export function diagnoseCompileError(log, program, describe = () => null) {
  const error = parseGlslError(log);
  const { blockId } = blameBlock(error, program);
  const { shape, plain } = explainError(error);
  const info = blockId ? describe(blockId) : null;
  const where = info?.name
    ? `Something in the block “${info.name}” doesn't fit.`
    : blockId
      ? "Something in one of your blocks doesn't fit."
      : "Something in the program doesn't fit.";
  const hint = blockId ? (info?.raw ? " Check the code you typed in it." : " Check its sockets.") : "";
  const friendly = [where + hint, plain].filter(Boolean).join(" ");
  return { blockId, friendly, details: String(log ?? "").trim(), shape, line: error?.line ?? null };
}
