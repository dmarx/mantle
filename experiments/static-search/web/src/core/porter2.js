// experiments/static-search/web/src/core/porter2.js
// The Snowball English stemmer ("Porter2"), from the algorithm's
// description at snowballstem.org/algorithms/english/stemmer.html.
// Written here rather than taken from a package, so the BM25 index and the
// queries against it run the same code (it builds in Node, searches in the
// browser). Agreement with PyStemmer over every word of nucleation is
// measured in results/bm25.md; it is a cross-check, not a dependency.
// Input is one lowercase word; letters outside a-z are non-vowels.
// PyStemmer bundles a later revision than the published description; the
// rules marked "(later revision)" were read off its output, so the two
// agree on the words results/bm25.md counts.

const VOWEL = new Set("aeiouy");
const isVowel = (w, i) => VOWEL.has(w[i]);
const DOUBLES = ["bb", "dd", "ff", "gg", "mm", "nn", "pp", "rr", "tt"];
const LI_ENDING = new Set("cdeghkmnrt");

const EXCEPTIONS = {
  skis: "ski", skies: "sky", dying: "die", lying: "lie", tying: "tie", idly: "idl", gently: "gentl",
  ugly: "ugli", early: "earli", only: "onli", singly: "singl", sky: "sky", news: "news", howe: "howe",
  atlas: "atlas", cosmos: "cosmos", bias: "bias", andes: "andes",
};
const AFTER_1A = new Set(["inning", "outing", "canning", "herring", "earring", "proceed", "exceed", "succeed",
  "evening"]); // evening: (later revision)
// R1 starts after these, not after the first vowel-consonant pair; past
// onwards are the (later revision).
const PREFIXES = ["gener", "commun", "arsen", "past", "univers", "later", "emerg", "organ", "inter"];

/** Where R1 starts: after the first non-vowel that follows a vowel (or after gener/commun/arsen). */
function regionAfter(w, from) {
  for (let i = from + 1; i < w.length; i++) if (!isVowel(w, i) && isVowel(w, i - 1)) return i + 1;
  return w.length;
}

/** Ends in a short syllable: vowel, then a non-vowel not w/x/Y, preceded by a non-vowel; or vowel+non-vowel as the whole word. */
function endsShort(w) {
  const n = w.length;
  if (n === 2) return isVowel(w, 0) && !isVowel(w, 1);
  return n >= 3 && !isVowel(w, n - 3) && isVowel(w, n - 2) && !isVowel(w, n - 1) && !"wxY".includes(w[n - 1]);
}

/** The longest of `suffixes` the word ends with, or null. */
const longest = (w, suffixes) => suffixes.find((s) => w.endsWith(s)) ?? null;
const byLength = (list) => [...list].sort((a, b) => b.length - a.length);

const STEP2 = Object.entries({
  ogist: "og", ization: "ize", ational: "ate", fulness: "ful", ousness: "ous", iveness: "ive", tional: "tion", biliti: "ble",
  lessli: "less", entli: "ent", ation: "ate", alism: "al", aliti: "al", ousli: "ous", iviti: "ive", fulli: "ful",
  enci: "ence", anci: "ance", abli: "able", izer: "ize", ator: "ate", alli: "al", bli: "ble", ogi: "og", li: "",
});
const STEP2_KEYS = byLength(STEP2.map(([k]) => k));
const STEP2_MAP = Object.fromEntries(STEP2);
const STEP3 = { ational: "ate", tional: "tion", alize: "al", icate: "ic", iciti: "ic", ical: "ic", ful: "", ness: "", ative: "" };
const STEP3_KEYS = byLength(Object.keys(STEP3));
const STEP4_KEYS = byLength(["al", "ance", "ence", "er", "ic", "able", "ible", "ant", "ement", "ment", "ent", "ism",
  "ate", "iti", "ous", "ive", "ize", "ion"]);

export function stem(word) {
  if (word.length <= 2) return word;
  if (Object.hasOwn(EXCEPTIONS, word)) return EXCEPTIONS[word];
  let w = word;
  // y at the start, or after a vowel, is a consonant: Y.
  w = [...w].map((c, i) => (c === "y" && (i === 0 || VOWEL.has(w[i - 1])) ? "Y" : c)).join("");
  const prefix = PREFIXES.find((p) => w.startsWith(p));
  const r1 = prefix ? prefix.length : regionAfter(w, 0);
  const r2 = regionAfter(w, r1);
  const inR1 = (s) => w.length - s.length >= r1;
  const inR2 = (s) => w.length - s.length >= r2;
  const cut = (s, add = "") => { w = w.slice(0, w.length - s.length) + add; };
  const hasVowel = (end) => { for (let i = 0; i < end; i++) if (isVowel(w, i)) return true; return false; };

  // Step 1a.
  const s1a = longest(w, ["sses", "ied", "ies", "us", "ss", "s"]);
  if (s1a === "sses") cut(s1a, "ss");
  else if (s1a === "ied" || s1a === "ies") cut(s1a, w.length > 4 ? "i" : "ie");
  else if (s1a === "s" && hasVowel(w.length - 2)) cut(s1a);
  if (AFTER_1A.has(w)) return w;

  // Step 1b.
  const s1b = longest(w, ["eedly", "ingly", "edly", "eed", "ing", "ed"]);
  if (s1b === "eed" || s1b === "eedly") {
    if (inR1(s1b)) cut(s1b, "ee");
  } else if (s1b === "ing" && w.length === 5 && w.endsWith("ying") && !isVowel(w, 0)) {
    cut("ying", "ie"); // vying, like dying (later revision)
  } else if (s1b && hasVowel(w.length - s1b.length)) {
    cut(s1b);
    if (["at", "bl", "iz"].some((e) => w.endsWith(e))) w += "e";
    else if (DOUBLES.some((d) => w.endsWith(d))) { if (w.length > 3) w = w.slice(0, -1); } // added: add (later revision)
    else if (r1 >= w.length && endsShort(w)) w += "e";
  }

  // Step 1c.
  if (w.length > 2 && (w.endsWith("y") || w.endsWith("Y")) && !isVowel(w, w.length - 2)) w = w.slice(0, -1) + "i";

  // Step 2.
  const s2 = longest(w, STEP2_KEYS);
  if (s2 && inR1(s2)) {
    const before = w[w.length - s2.length - 1];
    if (s2 === "ogi") { if (before === "l") cut(s2, "og"); }
    else if (s2 === "li") { if (LI_ENDING.has(before)) cut(s2); }
    else cut(s2, STEP2_MAP[s2]);
  }

  // Step 3.
  const s3 = longest(w, STEP3_KEYS);
  if (s3 && inR1(s3)) {
    if (s3 === "ative") { if (inR2(s3)) cut(s3); }
    else cut(s3, STEP3[s3]);
  }

  // Step 4.
  const s4 = longest(w, STEP4_KEYS);
  if (s4 && inR2(s4)) {
    if (s4 === "ion") { if ("st".includes(w[w.length - 4] ?? "-")) cut(s4); }
    else cut(s4);
  }

  // Step 5.
  if (w.endsWith("e")) {
    const rest = w.slice(0, -1);
    if (inR2("e") || (inR1("e") && !endsShort(rest))) w = rest;
  } else if (w.endsWith("l") && inR2("l") && w[w.length - 2] === "l") w = w.slice(0, -1);

  return w.replaceAll("Y", "y");
}
