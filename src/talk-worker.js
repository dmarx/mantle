// src/talk-worker.js
// The language model, in a worker of its own so writing never holds the page
// up. It answers {ask: id, chat, tokens, dtype} with {progress} while the
// model downloads (for whoever is waiting), {id, text} for each piece it
// writes, then {id, done}; or {id, error}. {stop: id} ends an answer early.
import { InterruptableStoppingCriteria, TextStreamer, env, pipeline } from "@huggingface/transformers";
import { MODEL, REVISION } from "./talk/model.js";

// The runtime from this site, not the CDN the library would ask; the weights from Hugging Face,
// kept by the browser after the first download.
const base = new URL(".", import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm` };
env.allowLocalModels = false;

let model = null;
const stopper = new InterruptableStoppingCriteria();
let writing = null; // the id of the answer being written
const stopped = new Set();

function load(dtype) {
  model ??= pipeline("text-generation", MODEL, {
    revision: REVISION, device: "webgpu", dtype,
    progress_callback: (p) => { if (p.status === "progress_total") postMessage({ progress: { loaded: p.loaded, total: p.total } }); },
  }).catch((error) => { model = null; throw error; }); // a failed download can be tried again
  return model;
}

async function answer({ ask: id, chat, tokens, dtype }) {
  try {
    const generate = await load(dtype);
    postMessage({ id, ready: true });
    if (!stopped.has(id)) {
      writing = id;
      stopper.reset();
      const prompt = generate.tokenizer.apply_chat_template(chat, { tokenize: false, add_generation_prompt: true, enable_thinking: false });
      const streamer = new TextStreamer(generate.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (text) => postMessage({ id, text }) });
      await generate(prompt, { max_new_tokens: tokens, do_sample: false, add_special_tokens: false, return_full_text: false, streamer, stopping_criteria: stopper });
    }
    postMessage({ id, done: true });
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  } finally {
    writing = null;
    stopped.delete(id);
  }
}

let queue = Promise.resolve(); // one answer at a time
addEventListener("message", ({ data }) => {
  if ("stop" in data) {
    if (data.stop === writing) stopper.interrupt();
    else stopped.add(data.stop);
  } else queue = queue.then(() => answer(data));
});
