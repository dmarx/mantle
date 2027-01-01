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
