// src/core/links.js
// A document's links, grouped by how each reads on its page (luria ADR-174). The record
// states an edge once; make_data's readings.py says how each end reads it: outbound as
// its own field, inbound as the converse its source declares, labelled by that field.
// Grouping by reading puts "Extends" and "Extended by" under their own names, and the
// two ends of a symmetric relation in one group. An inbound link with no converse has
// no name read backwards, so it is a plain back reference.

export function groupLinks(rows) {
  const named = [];
  const byReading = new Map();
  const unnamed = [];
  for (const l of rows) {
    const { reading } = l;
    if (!reading) {
      unnamed.push(l);
      continue;
    }
    let group = byReading.get(reading);
    if (!group) {
      group = { reading, label: l.label ?? reading, links: [] };
      byReading.set(reading, group);
      named.push(group);
    }
    group.links.push(l);
  }
  return { named, unnamed };
}
