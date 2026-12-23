// src/core/manuscripts.js
// The manuscripts views.yaml publishes (ADR-023), as the page reads them from
// data/manuscripts.json: their routes, a chapter and its neighbours, and the
// chapters a document is cited in. Pure, so the tests run them in Node.

/** A work's contents (no chapter) or one of its chapters. */
export function manuscriptHref({ work, chapter = null }) {
  return `#/manuscript/${encodeURIComponent(work)}${chapter ? `/${encodeURIComponent(chapter)}` : ""}`;
}

/** `/manuscript/<work>[/<chapter>]`, or null for any other path. */
export function parseManuscriptRoute(path) {
  const m = path.match(/^\/manuscript\/([^/]+)(?:\/([^/]+))?$/);
  return m ? { kind: "manuscript", work: decodeURIComponent(m[1]), chapter: m[2] ? decodeURIComponent(m[2]) : null } : null;
}

/** The work, the chapter (null for the contents) and the chapters either side; an unpublished one is refused by name. */
export function chapterOf(index, work, chapter) {
  const w = index.works.find((x) => x.work === work);
  if (!w) {
    const have = index.works.map((x) => x.work);
    throw new Error(`no manuscript \`${work}\` is published here${have.length ? `; the manuscripts are ${have.join(", ")}` : ""}`);
  }
  if (chapter === null) return { work: w, chapter: null, prev: null, next: null };
  const i = w.chapters.findIndex((c) => c.slug === chapter);
  if (i < 0) throw new Error(`\`${work}\` has no chapter \`${chapter}\`; its chapters are ${w.chapters.map((c) => c.slug).join(", ")}`);
  return { work: w, chapter: w.chapters[i], prev: w.chapters[i - 1] ?? null, next: w.chapters[i + 1] ?? null };
}

/** A document's citations ([work, chapter, mentions]) as links, in the order a reader meets them. */
export function citations(index, cited) {
  const out = [];
  for (const w of index.works) {
    for (const c of w.chapters) {
      const hit = cited.find(([work, chapter]) => work === w.work && chapter === c.slug);
      if (hit) out.push({ work: w.work, label: w.label, chapter: c.slug, title: c.title, mentions: hit[2], href: manuscriptHref({ work: w.work, chapter: c.slug }) });
    }
  }
  return out;
}
