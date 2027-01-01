# Can a small model in the browser hold a conversation with a record?

The page lets a reader talk to the record (ADR-tmpntd23). This measured which model is
small enough to download and good enough to use, and how each step of a turn
should work, on nucleation, whose entries are dense.

## Run

    npm install
    node run.mjs onnx-community/Qwen3.5-2B-ONNX-OPT q4 a5,u1   # whole conversations
    node expansion.mjs                                         # retrieval alone, without the model

Both use the page's own code (`src/talk/`). `questions.json` has eight
conversations the record speaks to (`a`) and four it doesn't (`u`).

## Conversations (2027-01-01)

Qwen3.5-2B at 4 bits, on the CPU. Everything it searched for and said is in
[results/conversations.md](results/conversations.md), read by the assistant
that built this, not by a second reader.

| messages | answered | declined |
|---|---|---|
| 13 the record speaks to | 8 | 5 |
| 4 it doesn't | 1 | 3 |

- **Best**: what happens to fetal cells that stay in the mother, then "do
  they help her or harm her?", understood and answered from other documents.
- **Worst**: it gave Kant a view on robots, taken from a later author whom a
  source reports.
- **The double-descent question fails.** The model doesn't know the name, no
  search finds the entries, and it declines. Nor did it name grokking or
  Goodhart's law from a description.
- Some answers are muddled: "Why not just store everything?" wanders into
  vocabulary sizes.

## What the searches are worth

`expansion.mjs`, on 34 descriptions of one document each
(`../static-search/queries.json`). The share whose document is reached:

| searches | found | found or linked | in the passages used | documents read |
|---|---|---|---|---|
| the reader's words alone | 0.676 | 0.676 | 0.618 | 11.9 |
| and the model's, told how | 0.765 | 0.765 | 0.706 | 23.3 |
| and the model's, shown how | 0.824 | 0.824 | 0.706 | 23.7 |

- One query is 0.029, so the last two rows are close. "Told how" is a prompt
  that describes the lines wanted; "shown how" gives two examples, and is the
  page's.
- **Looking around added none of these documents.** A description of one
  document can't show what its neighbours add to an answer, so this neither
  supports nor rules out that step.
- **How the searches are combined matters as much.** Fused with equal say, the
  model's searches found fewer than the reader's words alone (0.56 in the
  first ten, against 0.68). Keeping the reader's results whole and adding three
  from each other search is what found 0.824.
- **Many short passages beat a few long ones**: 0.59 in the passages used with
  700 characters, three to a document, six documents; 0.71 with 500, two and
  ten, and the lead search counted three times. These were chosen on the same
  34, from the middle of a plateau, so expect a little less elsewhere.
- **Having the model choose what to read** from the titles kept 0.53, against
  0.59 for ranking passages from everything, both with the longer passages.
  It was dropped, and this script doesn't rerun it.

## Which model (2026-12-31)

Measured on an earlier design, one paragraph from the first five results.
Six models at 4 bits, on four to seven questions each, in
[results/models.md](results/models.md).

| model | download (q4f16) | what it does |
|---|---|---|
| LFM2.5-350M | 0.26 GB | invents: a sourdough recipe with sour cream |
| Qwen3-0.6B | 0.57 GB | repeats the notes, and often adds that they don't answer |
| Qwen3.5-0.8B | 0.58 GB | declines well, garbles the ideas |
| LFM2.5-1.2B | 0.76 GB | fluent and vague, never declines |
| **Qwen3.5-2B** | **1.4 GB** | mostly grounded and cited; declined all three it should |
| Gemma 4 E2B | 3.1 GB | a little more careful, over twice the size |

## Not measured

Speed on a real graphics card, and the half-precision weights (q4f16) most
readers would get: these answers are q4's.
