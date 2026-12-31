// @vitest-environment jsdom
// tests/synthesis-panel.test.js
// The summary panel (src/synthesis.js) with a stand-in for its worker: when the model is asked for, what a
// reader is told, and what stopping stops. The model itself is not run here.
import { beforeEach, describe, expect, it, vi } from "vitest";

const workers = [];
class FakeWorker extends EventTarget {
  constructor(url) { super(); this.url = String(url); this.sent = []; this.terminated = false; workers.push(this); }
  postMessage(m) { this.sent.push(m); }
  terminate() { this.terminated = true; }
  says(data) { this.dispatchEvent(new MessageEvent("message", { data })); }
}
const read = async (code) => ({ code, title: `Title ${code}`, frontmatter: { summary: `Summary of ${code}.` }, body: "" });
const settle = () => new Promise((r) => setTimeout(r, 0));

async function panelFor({ adapter = { features: new Set(["shader-f16"]) }, codes = ["A-1", "A-2", "A-3", "A-4", "A-5", "A-6"], reader = read } = {}) {
  vi.resetModules(); // a visit's worker is the module's
  vi.stubGlobal("navigator", { gpu: adapter === undefined ? undefined : { requestAdapter: async () => adapter } });
  const { synthesisPanel } = await import("../src/synthesis.js");
  const make = () => {
    const panel = synthesisPanel({ question: "Why?", codes, fields: ["summary"], read: reader });
    document.body.replaceChildren(panel);
    return { panel, button: panel.querySelector("button"), status: panel.querySelector("[role=status]"), answer: panel.querySelector(".answer") };
  };
  const p = make();
  await settle();
  return { ...p, again: make };
}
beforeEach(() => { workers.length = 0; vi.stubGlobal("Worker", FakeWorker); });

describe("the summary panel", () => {
  it("starts nothing until asked, and says what asking will download and from where", async () => {
    const { button, status } = await panelFor();
    expect(workers).toHaveLength(0);
    expect(button.disabled).toBe(false);
    expect(status.textContent).toMatch(/1\.4 GB from huggingface\.co/);
    expect((await panelFor({ adapter: { features: new Set() } })).status.textContent).toMatch(/1\.6 GB/);
  });

  it("says why it can't, without an adapter", async () => {
    const { panel, button, status } = await panelFor({ adapter: null });
    expect([button.disabled, panel.dataset.state]).toEqual([true, "unavailable"]);
    expect(status.textContent).toMatch(/WebGPU/);
  });

  it("gives the model the first five results, and links what the answer cites", async () => {
    const { panel, button, status, answer } = await panelFor();
    button.click();
    await settle();
    const [{ ask: id, chat, dtype }] = workers[0].sent;
    expect(dtype).toBe("q4f16");
    expect(chat[1].content).toContain("[5] Title A-5\nSummary of A-5.");
    expect(chat[1].content).not.toContain("A-6");
    workers[0].says({ progress: { loaded: 5e8, total: 1.4e9 } });
    expect(status.textContent).toBe("Loading the model: 0.50 of 1.40 GB");
    workers[0].says({ id, text: "Because <b>it</b> is [2" });
    workers[0].says({ id, text: "]. Also [9]." });
    workers[0].says({ id, done: true });
    expect(panel.dataset.state).toBe("done");
    expect(answer.querySelector("b")).toBeNull(); // the model's text is never markup
    expect(answer.textContent).toBe("Because <b>it</b> is [A-2]. Also [9].");
    expect([...answer.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["#/doc/A-2"]);
    expect(answer.querySelector(".unknown").textContent).toBe("[9]");
    expect(panel.lastChild.textContent).toMatch(/can be wrong/);
  });

  it("ends the download when stopped before the model has loaded, and can start again", async () => {
    const { panel, button } = await panelFor();
    button.click();
    await settle();
    button.click();
    expect([workers[0].terminated, panel.dataset.state]).toEqual([true, "stopped"]);
    button.click();
    await settle();
    expect(workers).toHaveLength(2);
  });

  it("stops writing without losing a loaded model", async () => {
    const { panel, button } = await panelFor();
    button.click();
    await settle();
    const id = workers[0].sent[0].ask;
    workers[0].says({ id, text: "Half" });
    button.click();
    expect(workers[0].sent.at(-1)).toEqual({ stop: id });
    expect(workers[0].terminated).toBe(false);
    workers[0].says({ id, done: true });
    expect(panel.dataset.state).toBe("stopped");
  });

  it("lets a download finish for a reader who moved on, but writes nothing for them", async () => {
    const { button, again } = await panelFor();
    button.click();
    await settle();
    const id = workers[0].sent[0].ask;
    const next = again();
    workers[0].says({ progress: { loaded: 1, total: 2 } });
    expect(workers[0].sent.at(-1)).toEqual({ stop: id });
    expect(workers[0].terminated).toBe(false);
    await settle();
    next.button.click();
    await settle();
    expect(workers).toHaveLength(1); // the same model, still loading
  });

  it("shows a failure's reason: the model's, the worker's, or a document's", async () => {
    const a = await panelFor();
    a.button.click();
    await settle();
    workers[0].says({ id: workers[0].sent[0].ask, error: "no memory" });
    expect([a.panel.dataset.state, a.status.textContent]).toEqual(["error", "The model failed: no memory"]);
    a.button.click();
    await settle();
    workers[0].dispatchEvent(new Event("error"));
    expect(a.status.textContent).toMatch(/worker did not start/);
    a.button.click();
    await settle();
    expect(workers).toHaveLength(2); // a dead worker is replaced
    const b = await panelFor({ reader: async () => { throw new Error("HTTP 404"); } });
    b.button.click();
    await settle();
    expect(b.status.textContent).toBe("No summary: HTTP 404");
  });
});
