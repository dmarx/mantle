// experiments/static-search/web/tests/wordpiece.test.js
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeTokenizer, normalize, pretokenize } from "../src/core/wordpiece.js";

const MODEL = new URL("../../models/minishlab__blink-8M/tokenizer.json", import.meta.url);
const vectors = JSON.parse(readFileSync(new URL("./wordpiece-vectors.json", import.meta.url)));

describe("normalize and pretokenize", () => {
  it("drops controls, strips accents, lowercases per character and isolates punctuation", () => {
    expect(normalize("Émigré\u200b\u00adX\tΟΔΟΣ")).toBe("emigrex οδοσ");
    expect(pretokenize(normalize("ADR-065, e.g."))).toEqual(["adr", "-", "065", ",", "e", ".", "g", "."]);
    expect(pretokenize(normalize("日本"))).toEqual(["日", "本"]);
  });
});

describe.skipIf(!existsSync(MODEL))("blink-8M ids agree with `tokenizers`", () => {
  const model = JSON.parse(readFileSync(MODEL)).model;
  const vocab = [];
  for (const [t, i] of Object.entries(model.vocab)) vocab[i] = t;
  const tokenize = makeTokenizer({ vocab, unk: model.unk_token, prefix: model.continuing_subword_prefix,
    maxChars: model.max_input_chars_per_word });
  it(`on all ${vectors.cases.length} cases`, () => {
    const wrong = vectors.cases.filter((c) => JSON.stringify(tokenize(c.text)) !== JSON.stringify(c.ids));
    expect(wrong.map((c) => ({ text: c.text, want: c.ids, got: tokenize(c.text) }))).toEqual([]);
  });
});
