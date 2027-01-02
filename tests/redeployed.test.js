// tests/redeployed.test.js
// @vitest-environment jsdom
// A page opened before a deploy finds that the site has been published again (src/redeployed.js).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { loadAgain, redeployed, settled } from "../src/redeployed.js";

const html = (v) => readFileSync("index.html", "utf8").replace('"./app.js"', () => `"./app.js?v=${v}"`);
const answers = (...given) => { const f = vi.fn(async () => given.shift()); vi.stubGlobal("fetch", f); return f; };
const page = (v) => ({ ok: true, text: async () => html(v) });

beforeEach(() => { sessionStorage.clear(); document.head.innerHTML = '<script type="module" src="./app.js?v=old"></script>'; });
afterEach(() => vi.unstubAllGlobals());

describe("a page that failed", () => {
  it("is loaded again where the site has another script, which it asks the host for", async () => {
    const asked = answers(page("new"));
    expect(await redeployed()).toBe(true);
    expect(asked.mock.calls).toEqual([[location.href.split("#")[0], { cache: "no-cache" }]]);
  });

  it("is not where the site is the one it came from, or can't be asked", async () => {
    answers(page("old"), { ok: false, text: async () => html("new") }, { ok: true, text: async () => "<p>Sign in to this network</p>" });
    expect([await redeployed(), await redeployed(), await redeployed()]).toEqual([false, false, false]);
    vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
    expect(await redeployed()).toBe(false);
  });

  it("is once, whatever the host gives, until a page is shown", async () => {
    let v = 0;
    vi.stubGlobal("fetch", async () => page(`new${v += 1}`)); // another version each time it is asked
    let loads = 0;
    for (let i = 0; i < 50; i += 1) if (await redeployed()) loadAgain(() => { loads += 1; });
    expect(loads).toBe(1);
    settled();
    for (let i = 0; i < 50; i += 1) if (await redeployed()) loadAgain(() => { loads += 1; });
    expect(loads).toBe(2);
  });

  it("is marked before it is loaded again", () => {
    let marked = null;
    expect(loadAgain(() => { marked = sessionStorage.length; })).toBe(true);
    expect(marked).toBe(1);
  });

  it("is never where the mark can't be kept", async () => {
    answers(page("new"), page("new"));
    const load = vi.fn();
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    expect([await redeployed(), loadAgain(load)]).toEqual([true, false]);
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {} });
    expect(loadAgain(load)).toBe(false);
    vi.stubGlobal("sessionStorage", undefined);
    expect([await redeployed(), loadAgain(load)]).toEqual([false, false]);
    expect(load).not.toHaveBeenCalled();
  });
});
