// src/talk-page.js
// A conversation with the record (#/talk): the reader writes, a small
// language model in their browser searches the record, reads around what it
// finds and answers, citing it (src/talk/turn.js). Each answer shows how it
// was reached. Nothing is asked of the model's host until the reader sends
// a message, beside which the page says what that downloads and from where.
import { codeTitle, docLink, el } from "./dom.js";
import { HOST, NAME, weightsFor } from "./talk/model.js";
import { loaded, writer } from "./talk/writer.js";
import { Stopped, answerFrom, turn } from "./talk/turn.js";
import { SILENT, parts } from "./talk/prompts.js";
import { once } from "./core/once.js";

const weights = once(async () => weightsFor(await navigator.gpu?.requestAdapter()));

// The conversation outlives the page that shows it: a reader follows a citation and comes back to it.
const log = el("ol", { class: "turns", "aria-label": "The conversation" });
let history = [];
let running = null; // {stop} while an answer is being made
let shown = null; // the form on the page now, to tell it a turn has ended

const gb = (b) => (b / 1e9).toFixed(2);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** An answer's text, its paragraphs, and its citations as links. */
function prose(into, text, sources) {
  let p = el("p");
  const out = [p];
  for (const part of parts(text, sources)) {
    if (typeof part === "string") {
      part.split(/\n\s*\n/).forEach((t, i) => { if (i) out.push(p = el("p")); p.append(t); });
      continue;
    }
    const cite = el("span", { class: part.code ? "cite" : "unknown", ...(part.code ? {} : { title: "The model cited a source it wasn't given" }) });
    cite.append("[", part.code ? docLink(part.code) : String(part.n), "]");
    p.append(cite);
  }
  into.replaceChildren(...out.filter((x) => x.childNodes.length));
}

/** What is shown when the passages read don't say what was asked: that, and where the record comes closest. */
function closest({ sources, found }) {
  if (!found.length) return [el("p", {}, "No search of the record found anything for that.")];
  const ul = el("ul");
  for (const s of sources.slice(0, 3)) { const li = el("li"); li.append(...codeTitle(s.code, s.title)); ul.append(li); }
  return [el("p", {}, `${SILENT} Naming what you're after may help, if it has a name. The closest it comes:`), ul];
}

/** How an answer is being reached, filled in as the turn goes: the searches, what they found, and what was read. */
function trace() {
  const box = el("details", { class: "trace", hidden: "" });
  const summary = el("summary");
  box.append(summary);
  const said = [];
  const section = (title, items) => {
    const ul = el("ul");
    for (const item of items) { const li = el("li"); li.append(...[item].flat()); ul.append(li); }
    box.append(el("h3", {}, title), ul);
  };
  const note = (text) => { said.push(text); summary.textContent = said.join(" · "); box.hidden = false; };
  return { box, on: {
    searches: ({ queries }) => { note(count(queries.length, "search", "searches")); section("Searched for", queries); },
    found: ({ found, linked }) => {
      note(`${found.length} found, ${linked.length} linked to them`);
      section("Found", found.map((d) => codeTitle(d.code, d.title)));
      if (linked.length) section("Linked to what was found", linked.map((d) => [...codeTitle(d.code, d.title),
        ` (${d.via.map((v) => `${v.reading ? `${v.reading.replaceAll("_", " ")} ` : ""}${v.code}`).join(", ")})`]));
    },
    sources: ({ sources, read }) => {
      note(`${read} read, ${sources.length} used`);
      box.append(el("h3", {}, "Passages given to the model"));
      for (const [i, s] of sources.entries()) {
        const d = el("details");
        d.append(el("summary", {}, `[${i + 1}] ${s.title}`), ...s.passages.map((p) => el("blockquote", {}, p.heading ? `${p.heading}: ${p.text}` : p.text)));
        box.append(d);
      }
    },
  } };
}

/** Run `work` as what the page is doing, writing what it is at into `item`'s status; a stop or a failure is said there. */
async function run(item, status, dtype, work) {
  const say = (text) => { status.textContent = text; };
  const finish = (state, text) => { item.dataset.state = state; say(text); };
  let halted = false;
  let doing = "";
  const model = writer({ dtype, onProgress: ({ loaded: got, total }) => say(got < total ? `Loading the model: ${gb(got)} of ${gb(total)} GB` : "Starting the model…") });
  item.dataset.state = "working";
  running = { stop: () => { halted = true; say("Stopping…"); model.stop(); } };
  shown?.();
  try {
    await work({
      say: (text) => { doing = text; say(text); }, stopped: () => halted,
      write: (chat, opts) => { if (!loaded()) say("Loading the model…"); return model.write(chat, { ...opts, onText: (t) => { if (!halted) say(doing); opts.onText?.(t); } }); },
    });
    finish(halted ? "stopped" : "done", halted ? "Stopped." : "");
  } catch (error) {
    if (error instanceof Stopped || halted) finish("stopped", "Stopped.");
    else finish("error", `No answer: ${error?.message ?? error}`);
  } finally {
    running = null;
    shown?.();
  }
}

async function talk(question, { record, embed, fields, dtype }) {
  const item = el("li");
  const status = el("p", { class: "note", role: "status" });
  const answer = el("div", { class: "answer", "aria-live": "polite" });
  const how = trace();
  item.append(el("p", { class: "question" }, question), status, answer, how.box);
  log.append(item);
  item.scrollIntoView?.({ block: "nearest" });
  const before = [...history]; // the conversation this message continues
  const turned = { question, answer: null };
  await run(item, status, dtype, async ({ say, write, stopped }) => {
    say("Working out what to search for…");
    let sources = [];
    const on = (step) => {
      how.on[step.step]?.(step);
      if (step.step === "searches") say("Searching the record…");
      if (step.step === "found") say("Reading…");
      if (step.step === "sources") { sources = step.sources; say("Checking and answering…"); }
      if (step.step === "text") prose(answer, step.text, sources);
    };
    const done = await turn({ question, history: before, record, embed: await embed(), write, fields, on, stopped });
    turned.answer = done.answer;
    history.push(turned);
    if (done.answer !== null) { prose(answer, done.answer, done.sources); return; }
    const anyway = el("button", { type: "button", class: "quiet" }, "Write an answer from these anyway");
    anyway.addEventListener("click", () => {
      if (running) return;
      anyway.remove();
      const written = el("div");
      answer.append(el("p", { class: "note" }, "Written anyway, so check it against what it cites:"), written);
      run(item, status, dtype, async (r) => {
        r.say("Answering…");
        const text = await answerFrom(done, { history: before, write: r.write, on: ({ text: t }) => prose(written, t, done.sources) });
        prose(written, text, done.sources);
        turned.answer = text;
      });
    });
    answer.replaceChildren(...closest(done), ...(done.sources.length ? [anyway] : []));
  });
}

/**
 * The page. `record` is the record server's tools over this site (src/page-record.js), `embed` opens its
 * search's, `fields` what the site has the model read of a document before its body, `ask` a question to begin with.
 */
export function renderTalk({ record, embed, fields, title, ask = "" }) {
  const form = el("form", { class: "talk" });
  const box = el("textarea", { name: "message", rows: "2", placeholder: "Ask the record something", "aria-label": "Your message" });
  const button = el("button", {}, "Ask");
  const again = el("button", { type: "button", class: "quiet" }, "Start over");
  const note = el("p", { class: "note talk-note" });
  form.append(box, button, again);
  box.value = ask;
  let picked = null;
  const refresh = () => {
    button.textContent = running ? "Stop" : "Ask";
    button.disabled = !picked;
    again.hidden = !log.childElementCount || Boolean(running);
  };
  shown = refresh;
  refresh();
  weights().then((w) => {
    picked = w;
    note.textContent = !w ? "Answers are written in your browser, which needs WebGPU, and this browser doesn't offer it. Search still works."
      : `${NAME}, a small language model, runs in your browser, not on a server. ${loaded() ? "" : `Your first message downloads it, ${w.gb} GB from ${HOST}; your browser may keep it for next time. `}It can be wrong, so check what it cites.`;
    refresh();
  }, (error) => { note.textContent = `Answers are not available: ${error?.message ?? error}`; });
  const send = () => {
    if (running) { running.stop(); return; }
    const question = box.value.trim();
    if (!question || !picked) return;
    box.value = "";
    talk(question, { record, embed, fields, dtype: picked.dtype });
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); send(); });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!running) send(); } });
  again.addEventListener("click", () => { history = []; log.replaceChildren(); refresh(); box.focus(); });
  return { title: "Talk", nodes: [el("h1", {}, `Talk to ${title}`),
    el("p", { class: "blurb" }, "Ask in your own words. Each answer is written from what a search of the record finds and the documents linked to it, and cites them."),
    log, form, note] };
}
