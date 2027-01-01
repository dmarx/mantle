# Which language model can summarize a record in the browser?

The page can have a small model write a summary of a search's results
(ADR-tmpntd23). This measured which model is small enough to download and good
enough to use on nucleation, whose entries are dense.

## Run

    npm install
    node run.mjs onnx-community/Qwen3.5-2B-ONNX-OPT q4 a4,u1

Each model got the page's own chat (`src/core/synthesis.js`): a question
and the `statement` and `summary` of the first five results by meaning.
`questions.json` has eight the record speaks to (`a`) and four it doesn't
(`u`). Not every question was put to every model.

## Results (2026-12-31)

Six models at 4 bits, on the CPU, on four to seven questions each. The
answers were read against their sources by the assistant that built this,
not blind and not by a second reader. All of them are in
[results/answers.md](results/answers.md).

| model | download (q4f16) | what it does |
|---|---|---|
| LFM2.5-350M | 0.26 GB | invents: a sourdough recipe with sour cream |
| Qwen3-0.6B | 0.57 GB | repeats the notes, and often adds that they don't answer |
| Qwen3.5-0.8B | 0.58 GB | declines well, garbles the ideas |
| LFM2.5-1.2B | 0.76 GB | fluent and vague, never declines |
| **Qwen3.5-2B** | **1.4 GB** | mostly grounded and cited; declined all three it should |
| Gemma 4 E2B | 3.1 GB | a little more careful, over twice the size |

- **Abstract questions defeat it.** Asked what it means for an
  organization to have a will of its own, Qwen3.5-2B writes a confident
  muddle and then says the record doesn't answer.
- **An answer is no better than the search.** Neither engine finds the
  double-descent entries for "why does test error spike and then fall
  again".
- **Not measured:** speed on a real graphics card, and the half-precision
  weights (q4f16) most readers would get. These answers are q4's.
