// tests/talk.test.js
// A turn of a conversation with the record: passages cut, ranked and
// packed; the prompts and how their answers are read; and the turn itself,
// over a small record and a model that says what the test gives it.
import { describe, expect, it } from "vitest";
import { PASSAGE, clip, pack, passagesOf, plain, rankPassages } from "../src/talk/passages.js";
import { answering, expansion, judging, parts, queriesFrom, refused } from "../src/talk/prompts.js";
import { Stopped, gather, merge, turn } from "../src/talk/turn.js";

describe("passages", () => {
  const doc = { code: "A-1", title: "Double *descent*", frontmatter: { summary: "Error rises, then [falls](../x.md)." },
    body: `# A-1: Double descent\n\n<!-- hidden -->\nOpening words.\n\n## Why\n\n${"A sentence of some length here. ".repeat(40)}\n\n## Empty\n\n## Last\n\nShort one.\n\nShort two.\n` };

  it("reads the site's fields first, then the body under its headings, without markup or the title", () => {
    const got = passagesOf(doc, ["summary", "absent"]);
    expect(got[0]).toMatchObject({ code: "A-1", heading: null, text: "Error rises, then falls." });
    expect(got[1]).toMatchObject({ heading: null, text: "Opening words." });
    expect(got.at(-1)).toMatchObject({ heading: "Last", text: "Short one.\nShort two." });
    expect(JSON.stringify(got)).not.toMatch(/hidden|A-1: Double|Empty/);
  });
  it("cuts a long section into passages that fit and lose nothing", () => {
    const why = passagesOf(doc).filter((p) => p.heading === "Why");
    expect(why.length).toBeGreaterThan(1);
    expect(why.every((p) => p.text.length <= PASSAGE + 1)).toBe(true);
    expect(why.map((p) => p.text).join(" ").match(/A sentence/g)).toHaveLength(40);
  });
  it("loses nothing of a text with no sentence to break at", () => {
    const words = Array.from({ length: 400 }, (_, i) => `w${i}`).join(" ");
    const text = passagesOf({ code: "B-1", title: "B", body: words }).map((p) => p.text.replace(/…$/, "")).join(" ");
    expect(text).toBe(words);
  });
  it("clips at a sentence, or a word", () => {
    expect(clip("One two. Three four five.", 12)).toBe("One two.");
    expect(clip("onetwothree four five", 13)).toBe("onetwothree…");
  });
  it("leaves out markup a model would copy", () => expect(plain("**Bold** `code` ![alt](x.png)")).toBe("Bold code alt"));

  const ps = ["cats sleep all day", "dogs run", "a cat and a dog"].map((text, i) => ({ code: `D-${i % 2}`, title: "t", heading: null, text }));
  it("ranks by every query, by keyword and by meaning", () => {
    const none = { vectors: [null, null, null], asked: [null] };
    expect(rankPassages(ps, ["cats sleep"], none)[0].text).toBe("cats sleep all day");
    const v = [[1, 0], [0, 1], [0.6, 0.8]].map((x) => Float32Array.from(x));
    expect(rankPassages(ps, ["hounds"], { vectors: v, asked: [Float32Array.from([0, 1])] })[0].text).toBe("dogs run");
    expect(rankPassages([], ["x"], none)).toEqual([]);
  });
  it("packs the best that fit, a document's passages together in its order", () => {
    const ranked = [{ code: "A", title: "a", text: "aa2", at: 2 }, { code: "B", title: "b", text: "b".repeat(50), at: 5 },
      { code: "A", title: "a", text: "aa1", at: 1 }, { code: "C", title: "c", text: "cc", at: 9 }];
    expect(pack(ranked, { room: 20 }).map((s) => [s.code, s.passages.map((p) => p.text)])).toEqual([["A", ["aa1", "aa2"]], ["C", ["cc"]]]);
    expect(pack(ranked, { documents: 1, perDocument: 1 }).map((s) => s.passages.length)).toEqual([1]);
  });
});

describe("what the model is asked, and how it is read", () => {
  it("searches for the reader's own words, then the model's, without labels or repeats", () => {
    expect(queriesFrom("<think>hm</think>1. What is it?\n- \"double descent\"\nLine 3: **Why it falls.**\nwhat is IT?\n", "why tho"))
      .toEqual(["why tho", "What is it?", "double descent", "Why it falls."]);
    expect(queriesFrom("", "why tho")).toEqual(["why tho"]);
  });
  it("reminds the model of the conversation, without its citations", () => {
    const chat = JSON.stringify(expansion("And that?", [{ question: "What is X?", answer: "X is Y [1, 2]." }]));
    expect(chat).toContain("X is Y.");
    expect(chat).not.toContain("[1, 2]");
  });
  it("asks whether the sources say it, and reads a no however it is written", () => {
    expect(judging("q?", [{ title: "T", passages: [{ text: "x." }] }])[0].content).toContain("[1] T\nx.");
    expect(["No", "**No**", "no.", "<think></think> No"].map(refused)).toEqual([true, true, true, true]);
    expect(["Yes", "**Yes**", "Nothing", "", "I know"].map(refused)).toEqual([false, false, false, false, false]);
  });
  it("remembers what was asked when the record didn't say, and not the refusal", () => {
    const history = [{ question: "what of cats", answer: null }];
    expect(expansion("And?", history)[1].content).toContain("Reader: what of cats\n\nThe reader's message: And?");
  });
  it("gives the sources numbered, and what the message means rather than the turns before it", () => {
    const chat = answering("Why?", [{ code: "A-1", title: "T", passages: [{ heading: "H", text: "x." }] }], { meant: "Why x?" });
    expect(chat.map((m) => m.role)).toEqual(["system", "user"]);
    expect(chat[1].content).toContain("[1] T\nH: x.");
    expect(chat[1].content).toContain("Why?\n(That is: Why x?)");
  });
  it("reads citations, and marks one it wasn't given", () => {
    expect(parts("So [1, 4].", [{ code: "A-1" }])).toEqual(["So ", { n: 1, code: "A-1" }, { n: 4, code: null }, "."]);
    expect(parts("So [1].\n\n[1]\n[2]\n", [{ code: "A-1" }])).toEqual(["So ", { n: 1, code: "A-1" }, "."]);
  });
});

describe("a turn", () => {
  const docs = { "A-1": "Cats purr.", "A-2": "Dogs bark.", "A-3": "Purring heals bones." };
  const asked = [];
  const record = {
    async search({ query, near = null, engine }) {
      asked.push({ query, near, engine });
      return { results: (near ? ["A-3", "A-1"] : ["A-1", "A-2"]).map((code) => ({ code, title: `Title ${code}` })) };
    },
    async links({ code }) { return { links: code === "A-1" ? [{ code: "A-3", relation: "supports", reading: "supported_by" }] : [] }; },
    async show({ code }) { return { code, title: `Title ${code}`, frontmatter: {}, body: docs[code] }; },
  };
  const embed = async (texts) => texts.map(() => null);
  const model = (...says) => { const chats = []; return { chats, write: async (chat, { onText }) => { chats.push(chat); const t = says.shift(); onText?.(t); return t; } }; };

  it("searches, looks around what it finds, reads all of it, and answers when it says", async () => {
    const { write, chats } = model("purring\n", "Yes", "It heals [1].");
    const steps = [];
    const t = await turn({ question: "why do cats purr", record, embed, write, on: (s) => steps.push(s.step) });
    expect(t.queries).toEqual(["why do cats purr", "purring"]);
    expect(asked.some((a) => a.near === "A-1" && a.query === "purring" && a.engine === "hybrid")).toBe(true);
    expect(t.found.map((f) => f.code)).toEqual(["A-1", "A-2"]);
    expect(t.linked).toEqual([{ code: "A-3", title: "Title A-3", via: [{ n: 1, code: "A-1", reading: "supported_by" }] }]);
    expect(t.sources.map((s) => s.code)).toContain("A-3");
    expect(chats[2].at(-1).content).toContain("Purring heals bones.");
    expect(steps).toEqual(["searches", "found", "sources", "text"]);
    expect(t.answer).toBe("It heals [1].");
  });
  it("answers nothing when the sources don't say it", async () => {
    const t = await turn({ question: "q", record, embed, ...model("x y z", "**No**") });
    expect(t.answer).toBe(null);
    expect(t.sources.map((s) => s.code).sort()).toEqual(["A-1", "A-2", "A-3"]);
  });
  it("asks the model nothing more when nothing is found", async () => {
    const empty = { ...record, search: async () => ({ results: [] }) };
    const { write, chats } = model("x y z");
    expect(await turn({ question: "q", record: empty, embed, write })).toMatchObject({ sources: [], answer: null });
    expect(chats).toHaveLength(1);
  });
  it("stops between steps", async () => {
    let n = 0;
    await expect(turn({ question: "q", record, embed, ...model("x y z", "1", "a"), stopped: () => ++n > 1 })).rejects.toBeInstanceOf(Stopped);
  });
  const l = (s) => [...s].map((code) => ({ code, title: code }));
  it("keeps the lead search whole, and adds the best the others found that it lacks", () => {
    expect(gather([l("abc"), l("bxcdefg"), l("da")]).map((d) => d.code).join("")).toBe("abcxde");
    expect(gather([l("abc"), l("bx")], 1).map((d) => d.code).join("")).toBe("bxac");
  });
  it("lets the model's own-standing question lead once there is a conversation", async () => {
    asked.length = 0;
    const { write, chats } = model("do dogs purr", "yes", "a");
    await turn({ question: "do they", history: [{ question: "dogs?", answer: "Yes." }], record, embed, write });
    expect(chats[1].at(-1).content).toContain("Question: do dogs purr");
  });
  it("merges lists by rank", () => {
    expect(merge([l("abc"), l("bcd")]).map((r) => r.code)).toEqual(["b", "c", "a", "d"]);
  });
});
