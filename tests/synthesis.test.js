// tests/synthesis.test.js
// What the model is given, and what is made of what it writes (src/core/synthesis.js).
import { describe, expect, it } from "vitest";
import { SOURCE_CHARS, clip, messages, parts, sourceOf } from "../src/core/synthesis.js";

const doc = { code: "CLAIM-1", title: "A title", frontmatter: { statement: "Says [CLAIM-2](CLAIM-2.md)\n  plainly", summary: "Why it holds." }, body: "<!-- hidden -->\n# CLAIM-1\n\nThe body.\n" };

describe("a source", () => {
  it("is the fields the site names, in their order, with links as their text", () => {
    expect(sourceOf(doc, ["statement", "summary"])).toEqual({ code: "CLAIM-1", title: "A title", text: "Says CLAIM-2 plainly. Why it holds." });
    expect(sourceOf(doc, ["summary"]).text).toBe("Why it holds.");
  });
  it("is the body when the document carries none of them", () => {
    expect(sourceOf(doc, ["abstract"]).text).toBe("The body.");
    expect(sourceOf(doc, []).text).toBe("The body.");
  });
  it("is cut at a sentence, or a word, and never past the limit", () => {
    expect(clip("One two. Three four five.", 16)).toBe("One two. Three…");
    expect(clip("One two three. Four five.", 18)).toBe("One two three.");
    expect(clip("short", 10)).toBe("short");
    const long = sourceOf({ ...doc, frontmatter: { summary: "word ".repeat(2000) } }, ["summary"]).text;
    expect(long.length).toBeLessThanOrEqual(SOURCE_CHARS + 1);
  });
});

describe("the chat", () => {
  it("numbers the sources from one and ends with the question", () => {
    const [system, user] = messages("Why?", [{ code: "A-1", title: "First", text: "x" }, { code: "A-2", title: "Second", text: "y" }]);
    expect(system.role).toBe("system");
    expect(user.content).toContain("[1] First\nx\n\n[2] Second\ny");
    expect(user.content.endsWith("Question: Why?")).toBe(true);
  });
});

describe("an answer's parts", () => {
  const sources = [{ code: "A-1" }, { code: "A-2" }];
  it("cites the document a number names, several in one bracket included", () => {
    expect(parts("One [1]. Two [1, 2].", sources)).toEqual(["One ", { n: 1, code: "A-1" }, ". Two ", { n: 1, code: "A-1" }, { n: 2, code: "A-2" }, "."]);
  });
  it("says when a number names no source", () => {
    expect(parts("Three [3].", sources)[1]).toEqual({ n: 3, code: null });
    expect(parts("Zero [0].", sources)[1]).toEqual({ n: 0, code: null });
  });
  it("drops reasoning, finished or still being written", () => {
    expect(parts("<think>hm [1]</think>\n\nYes.", sources)).toEqual(["Yes."]);
    expect(parts("<think>hm", sources)).toEqual([]);
  });
  it("keeps markup as text", () => {
    expect(parts("<img src=x>", sources)).toEqual(["<img src=x>"]);
  });
});
