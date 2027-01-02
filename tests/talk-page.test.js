// @vitest-environment jsdom
// tests/talk-page.test.js
// The conversation page, with a worker that says what the test gives it:
// what is downloaded and when, Stop, a failure, and a conversation that
// outlives the page showing it.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sitePage } from "../src/site-page.jsx";
import Talk from "../templates/talk.jsx";

let workers;
let page;
let talking;
const gpu = (features) => vi.stubGlobal("navigator", { gpu: { requestAdapter: async () => ({ features: new Set(features) }) } });
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r)); };
const record = {
  search: async () => ({ results: [{ code: "A-1", title: "Cats" }] }),
  links: async () => ({ links: [] }),
  show: async ({ code }) => ({ code, title: "Cats", frontmatter: {}, body: "Cats purr." }),
};
// The page as the site shows it: what is under test is the conversation and the template mantle ships for it, together.
const open = () => {
  talking.open();
  page?.leave();
  page = sitePage("talk", Talk, { show: {} });
  document.body.replaceChildren(page.node);
  page.show({ conversation: talking, title: "Pets", ask: "" });
};
const send = (text) => {
  document.querySelector("textarea").value = text;
  document.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
};
const last = () => workers.at(-1);
const say = async (text) => { const { ask } = last().asks.at(-1); last().tell({ id: ask, ready: true }); last().tell({ id: ask, text }); last().tell({ id: ask, done: true }); await settle(); };

beforeEach(async () => {
  workers = [];
  vi.stubGlobal("Worker", class extends EventTarget {
    asks = []; stops = []; ended = false;
    constructor() { super(); workers.push(this); }
    postMessage(m) { if ("stop" in m) this.stops.push(m.stop); else this.asks.push(m); }
    terminate() { this.ended = true; }
    tell(data) { this.dispatchEvent(Object.assign(new Event("message"), { data })); }
  });
  gpu(["shader-f16"]);
  vi.resetModules();
  const { conversation } = await import("../src/talk/conversation.js");
  talking = conversation({ record, embed: async () => async (texts) => texts.map(() => null), fields: [] });
});
afterEach(() => vi.unstubAllGlobals());

it("starts nothing until a message is sent, and says what that downloads", async () => {
  open();
  await settle();
  expect(workers).toHaveLength(0);
  expect(document.body.textContent).toContain("1.4 GB from huggingface.co");
});

it("answers a message with its citations linked and how it was reached", async () => {
  open();
  await settle();
  send("why do cats purr");
  await settle();
  expect(last().asks[0]).toMatchObject({ dtype: "q4f16" });
  last().tell({ progress: { loaded: 7e8, total: 14e8 } });
  await settle();
  expect(document.querySelector("li .note").textContent).toBe("Loading the model: 0.70 of 1.40 GB");
  await say("purring");
  await say("yes");
  await say("They are content [1].\n\nOr not [7].");
  expect(document.querySelector("li").dataset.state).toBe("done");
  expect(document.querySelector(".answer a").getAttribute("href")).toBe("#/doc/A-1");
  expect(document.querySelectorAll(".answer p")).toHaveLength(2);
  expect(document.querySelector(".unknown").textContent).toBe("[7]");
  expect(document.querySelector(".trace").textContent).toContain("purring");
  expect(document.querySelector(".trace blockquote").textContent).toBe("Cats purr.");
});

it("keeps the conversation when the reader leaves and comes back, and sends it with the next message", async () => {
  open();
  await settle();
  send("first");
  await settle();
  await say("x y z"); await say("yes"); await say("An answer [1].");
  page.leave();
  open();
  await settle();
  expect(document.querySelectorAll("ol.turns > li")).toHaveLength(1);
  send("and then?");
  await settle();
  expect(JSON.stringify(last().asks.at(-1).chat)).toContain("An answer.");
  expect(workers).toHaveLength(1);
});

it("stops a download by ending the worker, and can be asked again", async () => {
  open();
  await settle();
  send("first");
  await settle();
  expect(document.querySelector("form button").textContent).toBe("Stop");
  document.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  await settle();
  expect(workers[0].ended).toBe(true);
  expect(document.querySelector("li").dataset.state).toBe("stopped");
  send("second");
  await settle();
  expect(workers).toHaveLength(2);
});

it("says when the record doesn't, and links what comes closest", async () => {
  open();
  await settle();
  send("first");
  await settle();
  await say("x y z"); await say("No");
  expect(document.querySelector("li").dataset.state).toBe("done");
  expect(document.querySelector(".answer").textContent).toContain("does not seem to say");
  expect(document.querySelector(".answer a").getAttribute("href")).toBe("#/doc/A-1");
  document.querySelector(".answer button").click();
  await settle();
  expect(document.querySelector("form button").textContent).toBe("Stop");
  await say("Cats, though [1].");
  expect(document.querySelector(".answer").textContent).toMatch(/Written anyway.*Cats, though \[A-1\]\./);
  expect(document.querySelector(".answer button")).toBe(null);
  send("and?");
  await settle();
  expect(JSON.stringify(last().asks.at(-1).chat)).toContain("Cats, though.");
});

it("says why there is no answer", async () => {
  open();
  await settle();
  send("first");
  await settle();
  last().tell({ id: last().asks[0].ask, error: "out of memory" });
  await settle();
  expect(document.querySelector("li").dataset.state).toBe("error");
  expect(document.querySelector("li .note").textContent).toBe("No answer: out of memory");
  expect(document.querySelector("form button").textContent).toBe("Ask");
});

it("without WebGPU, says so and sends nothing", async () => {
  vi.stubGlobal("navigator", {});
  open();
  await settle();
  expect(document.querySelector("form button").disabled).toBe(true);
  send("hello");
  await settle();
  expect(workers).toHaveLength(0);
  expect(document.body.textContent).toContain("needs WebGPU");
});

it("starts over, and only when nothing is being answered", async () => {
  open();
  await settle();
  const again = () => document.querySelector("form .quiet");
  expect(again().hidden).toBe(true);
  send("first");
  await settle();
  expect(again().hidden).toBe(true);
  await say("x y z"); await say("yes"); await say("An answer [1].");
  again().click();
  await settle();
  expect([document.querySelectorAll(".turns li").length, again().hidden, document.activeElement.name]).toEqual([0, true, "message"]);
});
