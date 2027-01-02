// scripts/dev-watch.mjs
// Tells `scripts/dev.mjs` what is saved in a record. Each folder is watched by itself, not each file, which is what
// Node's own recursive watch does on Linux: it loses a file that an editor saves by putting a new one in its place.
import { readdirSync, statSync, watch } from "node:fs";
import { join } from "node:path";

/**
 * Calls `saved(path)`, relative to `root`, for each file written, in the folders there are and in those made since, as
 * the folder of a record's first template is. `skip(path)` is a folder to leave alone. Returns what stops it.
 */
export function watchAll(root, saved, { skip = () => false } = {}) {
  const watched = new Map(); // folder, relative to the root -> its watcher
  const left = (name, path) => name.startsWith(".") || name === "node_modules" || skip(path);
  const drop = (folder) => { for (const [f, w] of watched) if (f === folder || f.startsWith(join(folder, "/"))) { w.close(); watched.delete(f); } };

  /** `late`, for a folder made after this began: what is in it already was not seen being written. */
  function add(folder, late) {
    if (watched.has(folder)) return;
    const w = watch(join(root, folder), (_, name) => { if (name) changed(join(folder, name), name); });
    w.on("error", () => drop(folder)); // it has gone
    watched.set(folder, w);
    for (const d of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = join(folder, d.name);
      if (d.isDirectory()) { if (!left(d.name, join(root, path))) add(path, late); } else if (late) saved(path);
    }
  }
  function changed(path, name) {
    if (statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory()) { if (!left(name, join(root, path))) add(path, true); return; }
    drop(path);
    saved(path);
  }
  add("", false);
  return () => { for (const w of watched.values()) w.close(); };
}
