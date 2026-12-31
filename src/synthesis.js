// src/synthesis.js
// The panel above a search's results that has a small language model, in the
// reader's browser, write a summary of the first few (ADR-034). Nothing is
// asked of the model's host until the reader presses the button, which says
// what it will download and from where.
import { docLink, el } from "./dom.js";
import { SOURCES, messages, parts, sourceOf } from "./core/synthesis.js";
import { HOST, NAME, weightsFor } from "./core/synthesis-model.js";
import { once } from "./core/once.js";

const weights = once(async () => weightsFor(await navigator.gpu?.requestAdapter()));

// One worker for the visit, so the model loads once whatever is searched for.
let worker = null;
let ready = false; // the model has loaded: it has written something
let last = 0;
const asked = new Map(); // id -> what to do with the worker's messages about it
const tellAll = (data) => { for (const tell of [...asked.values()]) tell(data); };

function drop() { // the worker and whatever it was doing, a download included
  worker?.terminate();
  worker = null;
  ready = false;
}
function start() {
  if (worker) return worker;
  worker = new Worker(new URL("synthesis-worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }) => (data.progress ? tellAll(data) : asked.get(data.id)?.(data)));
  worker.addEventListener("error", (e) => { drop(); tellAll({ error: e.message || "its worker did not start" }); });
  return worker;
}

/**
 * Ask the model; `on` is told {progress}, {text}, then {done} or {error}. Returns two ways to end it: `stop`,
 * the reader's, which ends a download too, and `leave`, for a reader who moved on, which lets one finish.
 */
function ask(chat, dtype, on) {
  const id = ++last;
  asked.set(id, (data) => {
    if (data.text) ready = true;
    if (data.done || data.error) asked.delete(id);
    on(data);
  });
  start().postMessage({ ask: id, chat, dtype });
  const leave = () => worker?.postMessage({ stop: id });
  return { leave, stop: () => { if (ready) leave(); else { drop(); tellAll({ done: true }); } } };
}

/** The panel for one page of results. `read(code)` gives {code, title, frontmatter, body}. */
export function synthesisPanel({ question, codes, fields, read }) {
  const used = codes.slice(0, SOURCES);
  const panel = el("section", { class: "synthesis", "aria-label": "Summary of the results", "data-state": "idle" });
  const button = el("button", { type: "button", disabled: "" }, "Summarize these results");
  const status = el("span", { class: "note", role: "status" });
  const answer = el("p", { class: "answer", "aria-live": "polite" });
  const note = el("p", { class: "note" });
  const controls = el("p");
  controls.append(button, status);
  panel.append(controls, answer, note);
  const say = (state, text = "") => { panel.dataset.state = state; status.textContent = text; };

  let picked = null;
  let stop = null;
  weights().then((w) => {
    picked = w;
    button.disabled = !w;
    if (!w) say("unavailable", "Summaries are written in your browser, which needs WebGPU, and this browser doesn't offer it.");
    else if (!ready) say("idle", `Written in your browser by a small language model (${NAME}). The first time, it downloads ${w.gb} GB from ${HOST}.`);
  }, (error) => say("error", `Summaries are not available: ${error?.message ?? error}`));

  function show(text, sources) {
    answer.replaceChildren(...parts(text, sources).map((p) => {
      if (typeof p === "string") return document.createTextNode(p);
      const cite = el("span", { class: p.code ? "cite" : "unknown", ...(p.code ? {} : { title: "The model cited a source it wasn't given" }) });
      cite.append("[", p.code ? docLink(p.code) : String(p.n), "]");
      return cite;
    }));
  }

  async function write() {
    button.textContent = "Stop";
    answer.replaceChildren();
    note.textContent = "";
    say("reading", "Reading the results…");
    let halted = false;
    let asking = null;
    stop = () => { halted = true; asking?.stop(); };
    const finish = (state, text) => { stop = null; button.textContent = "Summarize again"; say(state, text); };
    try {
      const sources = (await Promise.all(used.map(read))).map((d) => sourceOf(d, fields));
      if (halted) { finish("stopped", "Stopped."); return; }
      say("loading", ready ? "Reading…" : "Loading the model…");
      let text = "";
      asking = ask(messages(question, sources), picked.dtype, (data) => {
        if (!panel.isConnected && !halted) { halted = true; asking.leave(); } // the reader has moved on
        if (data.progress) {
          const { loaded, total } = data.progress;
          say("loading", loaded < total ? `Loading the model: ${(loaded / 1e9).toFixed(2)} of ${(total / 1e9).toFixed(2)} GB` : "Starting the model…");
        } else if (data.text) {
          text += data.text;
          show(text, sources);
          say("writing", "Writing…");
        } else if (data.error) finish("error", `The model failed: ${data.error}`);
        else if (data.done) {
          finish(halted ? "stopped" : "done", halted ? "Stopped." : "");
          if (text) note.textContent = `Written by ${NAME} from the ${sources.length === 1 ? "result" : `first ${sources.length} results`} below, not by this record. It can be wrong: check what it cites.`;
        }
      });
    } catch (error) {
      finish("error", `No summary: ${error?.message ?? error}`);
    }
  }
  button.addEventListener("click", () => { if (stop) { stop(); say(panel.dataset.state, "Stopping…"); } else write(); });
  return panel;
}
