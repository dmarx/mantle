// tests/describe.test.js
import { describe, expect, it } from "vitest";
import { descriptionOf, meaningOf, noteStyle, placeNote } from "../src/core/describe.js";

const manifest = { descriptions: { CLAIM: { fields: { role: "whose voice", line: "f" }, relations: { rests_on: "what it needs", line: "r" } } } };
const at = (left, top) => ({ left, top, bottom: top + 10 });
const view = { width: 400, height: 300 };
const size = { width: 200, height: 100 };

describe("descriptionOf", () => {
  it("is the scheme's own text for the name, as a field or a relation", () => {
    expect(descriptionOf(manifest, "CLAIM", "role")).toEqual({ kind: "fields", text: "whose voice" });
    expect(descriptionOf(manifest, "CLAIM", "rests_on")).toEqual({ kind: "relations", text: "what it needs" });
    expect(descriptionOf(manifest, "CLAIM", "line").kind).toBe("relations");
  });
  it("is null when the record gives none", () => {
    expect(descriptionOf(manifest, "CLAIM", "uses")).toBeNull();
    expect(descriptionOf(manifest, "CLAIM", "constructor")).toBeNull();
    expect(descriptionOf(manifest, "LINE", "rests_on")).toBeNull();
    expect(descriptionOf({}, "CLAIM", "rests_on")).toBeNull(); // data built before descriptions
  });
});

describe("meaningOf", () => {
  const values = { meanings: { fields: { CLAIM: { line: "lines" } }, values: { lines: { a: { text: "what it asks", code: "LINE-001" } } } } };
  it("is what the field's vocabulary says of the value", () =>
    expect(meaningOf(values, "CLAIM", "line", "a")).toEqual({ text: "what it asks", code: "LINE-001" }));
  it("is null when the record doesn't say", () => {
    expect(meaningOf(values, "CLAIM", "line", "b")).toBeNull();
    expect(meaningOf(values, "CLAIM", "line", "toString")).toBeNull();
    expect(meaningOf(values, "CLAIM", "role", "a")).toBeNull();
    expect(meaningOf(values, "CASE", "line", "a")).toBeNull();
    expect(meaningOf({}, "CLAIM", "line", "a")).toBeNull(); // data built before meanings
  });
});

describe("noteStyle", () => {
  const site = { notes: { cells: { values: { icon: false, open: ["text-hover"] } } } };
  it("is what the site set for the kind in the place", () => expect(noteStyle(site, "cells", "values").open).toEqual(["text-hover"]));
  it("is null where there is no note", () => {
    expect(noteStyle(site, "cells", "fields")).toBeNull();
    expect(noteStyle(site, "headers", "fields")).toBeNull();
    expect(noteStyle({}, "cells", "values")).toBeNull();
  });
});

describe("placeNote", () => {
  it("goes under what it describes", () => expect(placeNote(at(20, 50), size, view)).toEqual({ left: 20, top: 68 }));
  it("goes above when there is no room under", () => expect(placeNote(at(20, 250), size, view)).toEqual({ left: 20, top: 142 }));
  it("stays inside the right edge", () => expect(placeNote(at(390, 50), size, view).left).toBe(192));
  it("stays on screen when neither side has room", () =>
    expect(placeNote(at(20, 60), { width: 200, height: 280 }, view).top).toBe(12));
});
