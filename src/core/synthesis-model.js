// src/core/synthesis-model.js
// Which model writes summaries, and what fetching it costs a reader
// (ADR-034; experiments/browser-synthesis compares it with others). Pinned
// by revision, so a site asks for the files that were measured.
export const MODEL = "onnx-community/Qwen3.5-2B-ONNX-OPT";
export const REVISION = "ed446636739bf426e73c5a00714fd8e010d36c21";
export const NAME = "Qwen3.5-2B";
export const HOST = "huggingface.co";

/**
 * The weights a graphics adapter can run, and their size in GB: half-precision where it has it. Null for
 * no adapter: on the CPU a page has one thread, since Pages can't send the headers that allow more.
 */
export function weightsFor(adapter) {
  if (!adapter) return null;
  return adapter.features.has("shader-f16") ? { dtype: "q4f16", gb: 1.4 } : { dtype: "q4", gb: 1.6 };
}
