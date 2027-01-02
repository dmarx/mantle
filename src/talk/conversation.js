// src/talk/conversation.js
// A conversation with the record: what was asked, and how each answer is being reached, as data for the page that
// shows it (templates/talk.jsx says what each part is). A small language model in the reader's browser searches the record, reads
// around what it finds and answers, citing it (turn.js). It outlives the page: a reader follows a citation and comes
// back to it. Nothing is asked of the model's host until a message is sent.
import { once } from "../core/once.js";
import { HOST, NAME, weightsFor } from "./model.js";
import { loaded, writer } from "./writer.js";
import { Stopped, answerFrom, turn as take } from "./turn.js";
import { parts } from "./prompts.js";

const gb = (b) => (b / 1e9).toFixed(2);

/** An answer's text as paragraphs, each a list of text and citations: {code}, or {unknown: n} for a source it wasn't given. */
export function paragraphs(text, sources) {
  const out = [[]];
  for (const part of parts(text, sources)) {
    if (typeof part !== "string") { out.at(-1).push(part.code ? { code: part.code } : { unknown: part.n }); continue; }
    part.split(/\n\s*\n/).forEach((t, i) => { if (i) out.push([]); if (t) out.at(-1).push(t); });
  }
  return out.filter((p) => p.length);
}

/**
 * `record` is the record server's tools over this site (src/page-record.js), `embed` opens its search's, and `fields`
 * what the site has the model read of a document before its body. `get` gives the state, a new object at each change,
 * and `subscribe` says when there is one.
 */
export function conversation({ record, embed, fields }) {
  let state = { turns: [], running: false, model: null };
  let history = [];
  let running = null; // {stop} while an answer is being made
  let dtype = null;
  const heard = new Set();
  const change = (patch) => { state = { ...state, ...patch }; for (const f of heard) f(); };
  const describe = (w, error) => change({ model: { name: NAME, host: HOST, available: Boolean(w), gb: w?.gb ?? null, loaded: loaded(), error } });
  const weights = once(async () => weightsFor(await navigator.gpu?.requestAdapter()));

  /** Run `work` for the turn `id`, its status saying what it is at; a stop or a failure is said there. */
  async function run(id, work) {
    const set = (patch) => change({ turns: state.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
    const say = (status) => set({ status });
    let halted = false;
    let doing = "";
    const model = writer({ dtype, onProgress: ({ loaded: got, total }) => say(got < total ? `Loading the model: ${gb(got)} of ${gb(total)} GB` : "Starting the model…") });
    running = { stop: () => { halted = true; say("Stopping…"); model.stop(); } };
    change({ running: true });
    set({ state: "working" });
    try {
      await work({
        set, say: (text) => { doing = text; say(text); }, stopped: () => halted,
        write: (chat, opts) => { if (!loaded()) say("Loading the model…"); return model.write(chat, { ...opts, onText: (t) => { if (!halted) say(doing); opts.onText?.(t); } }); },
      });
      set(halted ? { state: "stopped", status: "Stopped." } : { state: "done", status: "" });
    } catch (error) {
      if (error instanceof Stopped || halted) set({ state: "stopped", status: "Stopped." });
      else set({ state: "error", status: `No answer: ${error?.message ?? error}` });
    } finally {
      running = null;
      change({ running: false, model: { ...state.model, loaded: loaded() } });
    }
  }

  const unfinished = new Map(); // what an answer can still be written from, by turn
  async function ask(question) {
    if (running || !dtype || !question.trim()) return;
    const id = (state.turns.at(-1)?.id ?? 0) + 1;
    const said = { question: question.trim(), answer: null };
    const before = [...history]; // the conversation this message continues
    change({ turns: [...state.turns, { id, question: said.question, state: "working", status: "", searches: null, found: null, linked: [], read: null, sources: null, answer: null, closest: null, unwritten: false, written: null }] });
    await run(id, async ({ set, say, write, stopped }) => {
      say("Working out what to search for…");
      let sources = [];
      const on = (step) => {
        if (step.step === "searches") { set({ searches: step.queries }); say("Searching the record…"); }
        if (step.step === "found") { set({ found: step.found, linked: step.linked }); say("Reading…"); }
        if (step.step === "sources") { sources = step.sources; set({ read: step.read, sources }); say("Checking and answering…"); }
        if (step.step === "text") set({ answer: paragraphs(step.text, sources) });
      };
      const done = await take({ question: said.question, history: before, record, embed: await embed(), write, fields, on, stopped });
      said.answer = done.answer;
      history.push(said);
      if (done.answer !== null) { set({ answer: paragraphs(done.answer, done.sources) }); return; }
      // The passages read don't say what was asked: where the record comes closest, and an answer from them if it is wanted.
      unfinished.set(id, { done, said });
      set({ answer: null, closest: done.found.length ? done.sources.slice(0, 3).map(({ code, title }) => ({ code, title })) : [], unwritten: done.sources.length > 0 });
    });
  }

  function writeAnyway(id) {
    if (running || !unfinished.has(id)) return;
    const { done, said } = unfinished.get(id);
    unfinished.delete(id);
    run(id, async ({ set, say, write }) => {
      set({ unwritten: false, written: [] });
      say("Answering…");
      const text = await answerFrom(done, { write, on: ({ text: t }) => set({ written: paragraphs(t, done.sources) }) });
      set({ written: paragraphs(text, done.sources) });
      said.answer = text;
    });
  }

  return {
    get: () => state,
    subscribe(f) { heard.add(f); return () => heard.delete(f); },
    /** Finds out what this browser can run, which the page says before a message is sent. */
    open: () => weights().then((w) => { dtype = w?.dtype ?? null; describe(w, null); }, (error) => describe(null, String(error?.message ?? error))),
    ask, writeAnyway,
    stop: () => running?.stop(),
    restart() { if (running) return; history = []; unfinished.clear(); change({ turns: [] }); },
  };
}
