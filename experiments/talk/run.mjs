// experiments/browser-synthesis/run.mjs
// Ask a small language model questions.json's questions over a published
// record, with the chat and the sources the page gives it
// (src/core/synthesis.js), and print what it writes. Runs on the CPU, so
// its times say nothing about a browser's.
//
//   npm install && node run.mjs onnx-community/Qwen3.5-2B-ONNX-OPT [q4] [id,id,…]
import { readFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { messages, sourceOf } from "../../src/core/synthesis.js";
import { openRecord } from "../../src/mcp/record.js";
import { openSource } from "../../src/mcp/source.js";

const [model, dtype = "q4", only] = process.argv.slice(2);
if (!model) throw new Error("name a model: node run.mjs MODEL [DTYPE] [IDS]");
const questions = Object.entries(JSON.parse(readFileSync(new URL("questions.json", import.meta.url))));
const record = openRecord(openSource("https://dmarx.github.io/nucleation/"));
const write = await pipeline("text-generation", model, { dtype });
for (const [id, question] of questions.filter(([k]) => !only || only.split(",").includes(k))) {
  const { results } = await record.search({ query: question, size: 5 });
  const sources = await Promise.all(results.map(async ({ code }) => sourceOf(await record.show({ code }), ["statement", "summary"])));
  const prompt = write.tokenizer.apply_chat_template(messages(question, sources), { tokenize: false, add_generation_prompt: true, enable_thinking: false });
  const t0 = performance.now();
  const [{ generated_text: text }] = await write(prompt, { max_new_tokens: 256, do_sample: false, add_special_tokens: false, return_full_text: false });
  console.log(`\n[${id}] ${question}\n${results.map((r, i) => `[${i + 1}] ${r.code}`).join(" ")}  ${((performance.now() - t0) / 1000).toFixed(0)} s\n${text.trim()}`);
}
process.exit(0); // DuckDB's worker would keep Node running
