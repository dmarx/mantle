// src/core/describe.js
// What the record's configuration says a field or relation means (the
// manifest's `descriptions`, mantle/descriptions.py), and where a note about
// it goes on the screen. No DOM here: field-note.js has that.

/** The description of `field` on a document of `scheme`, or null when the record gives none. */
export function descriptionOf(manifest, scheme, field) {
  const fields = manifest.descriptions?.[scheme];
  return (fields && Object.hasOwn(fields, field) && fields[field]) || null;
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
