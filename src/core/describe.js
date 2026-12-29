// src/core/describe.js
// What the record says a field, a relation or a vocabulary's value means (the
// manifest's `descriptions` and `meanings`, mantle/descriptions.py), and where a note about
// it goes on the screen. No DOM here: field-note.js has that.

const own = (table, key) => (table && Object.hasOwn(table, key) ? table[key] : null);

/** What the record says `name` means on a document of `scheme`: {kind, text}, or null when it says nothing. A name
 *  that is both a field and a relation is described as the relation. */
export function descriptionOf(manifest, scheme, name) {
  const names = own(manifest.descriptions, scheme);
  for (const kind of ["relations", "fields"]) {
    const text = own(names?.[kind], name);
    if (text) return { kind, text };
  }
  return null;
}

/** How notes on `kind` work in `place` (views.yaml `notes`, mantle/notes.py): {icon, open}, or null for no note. */
export const noteStyle = (manifest, place, kind) => own(own(manifest.notes, place), kind);

/** What `value` means in `field` of a `scheme` document: {text, label?, code?}, or null when the record doesn't say. */
export function meaningOf(manifest, scheme, field, value) {
  const vocabulary = own(own(manifest.meanings?.fields, scheme), field);
  return (vocabulary && own(manifest.meanings.values[vocabulary], value)) || null;
}

/** Where a note of `size` goes for an `anchor` rectangle: under it, or above when only that fits, and
 *  always inside the `view` by `gap`. */
export function placeNote(anchor, size, view, gap = 8) {
  const within = (at, length, room) => Math.max(gap, Math.min(at, room - length - gap));
  const under = anchor.bottom + gap;
  const above = anchor.top - gap - size.height;
  const fits = under + size.height + gap <= view.height || above < gap;
  return { left: within(anchor.left, size.width, view.width), top: within(fits ? under : above, size.height, view.height) };
}
