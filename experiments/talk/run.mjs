// experiments/talk/run.mjs
// Hold questions.json's conversations with a published record, as the page
// does (src/talk/turn.js), and print each step of every turn. The model runs
// on the CPU here, so its times say nothing about a browser's.
//
//   npm install && node run.mjs onnx-community/Qwen3.5-2B-ONNX-OPT [q4] [id,id,…] [threads]
// MODELS names a directory to read models from, in place of Hugging Face.
import { readFileSync } from "node:fs";
import { env, pipeline, TextStreamer } from "@huggingface/transformers";
import { openRecord } from "../../src/mcp/record.js";
import { openSource } from "../../src/mcp/source.js";
import { SILENT } from "../../src/talk/prompts.js";
import { turn } from "../../src/talk/turn.js";

const [model, dtype = "q4", only, threads] = process.argv.slice(2);
if (!model) throw new Error("name a model: node run.mjs MODEL [DTYPE] [IDS] [THREADS]");
if (process.env.MODELS) { env.allowRemoteModels = false; env.localModelPath = process.env.MODELS; }
const talks = Object.entries(JSON.parse(readFileSync(new URL("questions.json", import.meta.url))));
const source = openSource(process.env.RECORD ?? "https://dmarx.github.io/nucleation/");
const record = openRecord(source);
const searcher = await (await source.snapshot()).searcher();
const generate = await pipeline("text-generation", model, { dtype, ...(threads ? { session_options: { intraOpNumThreads: Number(threads) } } : {}) });
const secs = (t0) => `${((performance.now() - t0) / 1000).toFixed(0)} s`;

async function write(chat, { tokens }) {
  const prompt = generate.tokenizer.apply_chat_template(chat, { tokenize: false, add_generation_prompt: true, enable_thinking: false });
  const t0 = performance.now();
  const [{ generated_text: text }] = await generate(prompt, { max_new_tokens: tokens, do_sample: false, add_special_tokens: false, return_full_text: false });
  console.log(`  (${generate.tokenizer.encode(prompt).length} tokens in, ${secs(t0)})`);
  return text;
}
const on = (s) => {
  if (s.step === "searches") console.log("searches:", s.queries.slice(1).map((q) => `\n  ${q}`).join(""));
  if (s.step === "found") console.log(`found: ${s.found.map((d) => `\n  ${d.code} ${d.title}`).join("")}\nlinked: ${s.linked.map((d) => `\n  ${d.code} ${d.title} — ${d.via.map((v) => `${v.reading} ${v.code}`).join(", ")}`).join("")}`);
  if (s.step === "sources") console.log(`sources (${s.read} documents read):`, s.sources.map((x, i) => `[${i + 1}] ${x.code}×${x.passages.length}`).join(" "));
};
for (const [id, talk] of talks.filter(([k]) => !only || only.split(",").includes(k))) {
  const history = [];
  for (const question of [talk].flat()) {
    console.log(`\n=== [${id}] ${question}`);
    const t = await turn({ question, history, record, embed: searcher.embed, write, fields: ["statement", "summary"], on });
    history.push(t);
    console.log(`answer: ${(t.answer ?? SILENT).trim()}`);
  }
}
process.exit(0); // DuckDB's worker would keep Node running
