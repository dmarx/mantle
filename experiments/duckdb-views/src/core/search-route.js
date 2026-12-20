// experiments/duckdb-views/src/core/search-route.js
// The search route: #/search?engine=bm25&q=…&like=CODE&scheme=…&boost=1&near=CODE&hops=1|2&page=N.
// engine is blink8m (by meaning; the default) or bm25 (by keyword).
// What each option does is static-search's (web/src/search.js, rank.js).

/** The boost's alpha when `boost=1`: the value evaluated (static-search README, "Graph options"). */
export const BOOST = 0.3;
import { ENGINES } from "../../../static-search/web/src/search.js";

export { ENGINES };
const DEFAULTS = { engine: "blink8m", q: "", like: null, scheme: null, boost: false, near: null, hops: 2, page: 1 };

export function parseSearch(hash) {
  const p = new URLSearchParams(hash.split("?")[1] ?? "");
  const rawPage = p.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage) || Number(rawPage) < 1) throw new Error(`page \`${rawPage}\` is not a positive whole number`);
  const rawHops = p.get("hops") ?? "2";
  if (rawHops !== "1" && rawHops !== "2") throw new Error(`hops \`${rawHops}\` is neither 1 nor 2`);
  const engine = p.get("engine") ?? "blink8m";
  if (!Object.hasOwn(ENGINES, engine)) throw new Error(`search engine \`${engine}\` is not one of ${Object.keys(ENGINES).join(", ")}`);
  const rawBoost = p.get("boost") ?? "0";
  if (rawBoost !== "0" && rawBoost !== "1") throw new Error(`boost \`${rawBoost}\` is neither 0 nor 1`);
  return { engine, q: p.get("q") ?? "", like: p.get("like") || null, scheme: p.get("scheme") || null, boost: rawBoost === "1",
    near: p.get("near") || null, hops: Number(rawHops), page: Number(rawPage) };
}

export function searchHref(state, patch = {}) {
  const next = { ...state, ...patch };
  const p = new URLSearchParams();
  for (const k of Object.keys(DEFAULTS)) {
    const v = next[k];
    if (v === DEFAULTS[k] || v === null || v === "") continue;
    p.set(k, k === "boost" ? "1" : String(v));
  }
  const s = p.toString();
  return `#/search${s ? `?${s}` : ""}`;
}

export function searchOptions(state) {
  return { engine: state.engine, q: state.q || null, like: state.like, scheme: state.scheme, boost: state.boost ? BOOST : 0,
    near: state.near, hops: state.hops, page: state.page };
}
