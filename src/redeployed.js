// src/redeployed.js
// Loads the site again when a page fails because the site has been published since this page loaded. A deploy replaces
// a page's files, so one opened before it can't fetch a part it had not needed yet, as a template is. index.html names
// app.js by what is in it, and app.js its templates by what is in them, so one that names another app.js has other files.
//
// It can't go round: a tab is marked before it is loaded again, a marked tab never is, and only a page that was shown
// takes the mark off. So there is one load at most for a page the reader asked for, whatever the host answers. Where
// the mark can't be kept, there is none.
const MARK = "mantle:reloaded";
const scriptOf = (html) => html.match(/<script type="module" src="([^"]*app\.js[^"]*)"/)?.[1] ?? null;
const kept = (use) => { try { return use(window.sessionStorage); } catch { return null; } };

/** A page was shown, so the next that fails may load the site again. */
export const settled = () => { kept((s) => s.removeItem(MARK)); };

/** Whether a page that failed would find other files if the site were loaded again, which it has not just been. */
export async function redeployed() {
  if (kept((s) => s.getItem(MARK) === null) !== true) return false;
  const mine = document.querySelector('script[type="module"][src*="app.js"]')?.getAttribute("src");
  const now = await fetch(location.href.split("#")[0], { cache: "no-cache" }).then((r) => (r.ok ? r.text() : "")).then(scriptOf).catch(() => null);
  return Boolean(mine && now && now !== mine);
}

/** Marks the tab, and only then calls `load`; false where it could not be marked, and nothing was loaded. */
export function loadAgain(load = () => location.reload()) {
  if (kept((s) => { s.setItem(MARK, "1"); return s.getItem(MARK); }) !== "1") return false;
  load();
  return true;
}
