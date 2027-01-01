// src/talk/writer.js
// The page's end of the language model (src/talk-worker.js): one worker for
// the visit, so the model loads once whatever is asked of it.

let worker = null;
let ready = false; // the model has loaded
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
  worker = new Worker(new URL("talk-worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }) => {
    if (data.ready) ready = true;
    if (data.progress) tellAll(data); else asked.get(data.id)?.(data);
  });
  worker.addEventListener("error", (e) => { drop(); tellAll({ error: e.message || "its worker did not start" }); });
  return worker;
}

export const loaded = () => ready;

/**
 * The model as src/talk/turn.js calls it: `write(chat, {tokens, onText})` resolves to the text written, and
 * `onProgress({loaded, total})` follows a download. `stop()` ends what is being written, which then resolves
 * to what there is of it, or a download, which rejects nothing: it resolves to no text.
 */
export function writer({ dtype, onProgress = () => {} }) {
  let current = null;
  const write = (chat, { tokens, onText = () => {} }) => new Promise((resolve, reject) => {
    const id = ++last;
    let text = "";
    current = id;
    asked.set(id, (data) => {
      if (data.progress) onProgress(data.progress);
      if (data.text) { text += data.text; onText(text); }
      if (!data.done && !data.error) return;
      asked.delete(id);
      current = null;
      if (data.error) reject(new Error(data.error)); else resolve(text);
    });
    start().postMessage({ ask: id, chat, tokens, dtype });
  });
  const stop = () => {
    if (current === null) return;
    if (ready) worker.postMessage({ stop: current });
    else { drop(); tellAll({ done: true }); }
  };
  return { write, stop };
}
