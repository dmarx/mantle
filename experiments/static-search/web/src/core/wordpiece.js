// experiments/static-search/web/src/core/wordpiece.js
// A BERT WordPiece tokenizer, as Hugging Face `tokenizers` runs one with a
// BertNormalizer (clean_text, handle_chinese_chars, lowercase, accents
// stripped) and a BertPreTokenizer. tests/wordpiece.test.js checks it
// against that library's ids for blink-8M (tests/wordpiece-vectors.json).
//
// No special tokens are added: a static model embeds the tokens alone.

const CJK = [[0x4e00, 0x9fff], [0x3400, 0x4dbf], [0x20000, 0x2a6df], [0x2a700, 0x2b73f],
  [0x2b740, 0x2b81f], [0x2b820, 0x2ceaf], [0xf900, 0xfaff], [0x2f800, 0x2fa1f]];
const isCJK = (cp) => CJK.some(([a, b]) => cp >= a && cp <= b);
const WHITESPACE = /^[\t\n\r ]$|^\p{White_Space}$/u;
const OTHER = /^\p{C}$/u; // Cc, Cf, Cs, Co, Cn: what `clean_text` drops
const MARK = /^\p{Mn}$/u;
const PUNCT = /^[!-\/:-@\[-`{-~]$|^\p{P}$/u;

/** BertNormalizer: drop controls, map whitespace to a space, pad CJK, strip accents, lowercase. */
export function normalize(text) {
  let out = "";
  for (const c of text) {
    const cp = c.codePointAt(0);
    if (cp === 0 || cp === 0xfffd || (OTHER.test(c) && !"\t\n\r".includes(c))) continue;
    if (WHITESPACE.test(c)) out += " ";
    else if (isCJK(cp)) out += ` ${c} `;
    else out += c;
  }
  let stripped = "";
  for (const c of out.normalize("NFD")) if (!MARK.test(c)) stripped += c;
  // Per character, as Rust's char::to_lowercase: no final-sigma rule.
  let lower = "";
  for (const c of stripped) lower += c.toLowerCase();
  return lower;
}

/** BertPreTokenizer: split on whitespace, and every punctuation character is a word of its own. */
export function pretokenize(text) {
  const words = [];
  let word = "";
  for (const c of text) {
    if (WHITESPACE.test(c)) {
      if (word) words.push(word);
      word = "";
    } else if (PUNCT.test(c)) {
      if (word) words.push(word);
      words.push(c);
      word = "";
    } else word += c;
  }
  if (word) words.push(word);
  return words;
}

/**
 * makeTokenizer({vocab: [token by id], unk: "[UNK]", prefix: "##", maxChars: 100})
 * returns text => ids. A literal unknown token in the text is that token,
 * matched before normalization, as `tokenizers` matches an added token.
 */
export function makeTokenizer({ vocab, unk = "[UNK]", prefix = "##", maxChars = 100 }) {
  const ids = new Map(vocab.map((t, i) => [t, i]));
  const unkId = ids.get(unk);
  const piece = (word) => {
    const chars = Array.from(word);
    if (chars.length > maxChars) return [unkId];
    const out = [];
    for (let start = 0; start < chars.length;) {
      let end = chars.length;
      let found;
      for (; end > start; end--) {
        const sub = (start > 0 ? prefix : "") + chars.slice(start, end).join("");
        found = ids.get(sub);
        if (found !== undefined) break;
      }
      if (found === undefined) return [unkId];
      out.push(found);
      start = end;
    }
    return out;
  };
  return (text) => text.split(unk).flatMap((part, i) => [
    ...(i > 0 ? [unkId] : []),
    ...pretokenize(normalize(part)).flatMap(piece),
  ]);
}
