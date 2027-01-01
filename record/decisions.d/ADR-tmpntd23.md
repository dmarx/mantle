---
status: Proposed
title: 'A reader can talk to the record: a small language model in their browser searches it, reads around what it finds, and answers with citations'
version: 1
tags:
- product
- architecture
date: '2027-01-01'
influenced_by:
- ADR-001
- ADR-011
- ADR-024
- ADR-tmp71ahx
summary: >-
  A site can offer a conversation with its record, at `#/talk`. In each turn
  Qwen3.5-2B, run in the visitor's browser on WebGPU, turns the message into
  searches; the record server's own tools run them and look at what is linked
  to the best results; the passages that bear on the question are isolated
  from everything found; the model says whether they answer it, and if so
  answers from them, citing each. Off unless views.yaml asks for it, and
  nothing is downloaded (1.4 GB, from huggingface.co) until a reader sends a
  message. Rejected: summarizing a page of search results; letting the model
  choose what to read; an agent loop; smaller models; and a hosted API.
---

# ADR-tmpntd23: A reader can talk to the record: a small language model in their browser searches it, reads around what it finds, and answers with citations

## Context

A record is written to be checked: codes, provenance, dense prose. That makes
it hard to read for someone who only wants to know what it says about a
question. The owner asked on 2026-12-31 for a model that writes something more
readable from nucleation's content. The first version was a button that
summarized a page of search results, and it wasn't what they meant: they wanted
"a RAG interface inviting the user to talk to the record", where each turn
expands the question into searches, runs them through the MCP, examines the
neighbourhoods of the results, isolates what is relevant, and answers from it.

Pages runs no server ([ADR-001](ADR-001.md) R8), so the model runs in the visitor's browser.
Its weights are too big for Pages to hold. [ADR-011](ADR-011.md) says a visitor's browser
asks no third party, so this needs an exception, and a narrow one.

## Decision

**A turn is a fixed sequence, and the model writes at three points of it**
(`src/talk/turn.js`):

1. **Expand.** The model writes the message as a question that stands on its
   own, the names a specialist would use, and a sentence that might answer it.
   The reader's own words are always searched too, and lead, unless the
   conversation has begun; then the rewritten question leads, since "does it
   help her?" means nothing alone.
2. **Search** by every line, with the hybrid engine ([ADR-tmp71ahx](ADR-tmp71ahx.md)). The lead
   search's ten results are kept whole, and each other search adds three.
3. **Look around**: what is linked to each search's best result, ranked by the
   same searches.
4. **Isolate.** All of it is read, 20 to 30 documents, and cut into passages.
   They are ranked by meaning and keyword, and about nine are kept, two at most
   from one document.
5. **Judge.** The model is asked whether any passage says what was asked. If
   not, the page says the record doesn't seem to say, links the closest
   documents, and offers to write an answer from them anyway.
6. **Answer**, from the passages. The earlier turns are not shown again: shown its
   last answer, the model wrote it out a second time.

**The tools are the record server's.** Steps 2 to 4 call `search`, `links` and
`show` of `src/mcp/record.js`, the functions an agent is given over MCP
([ADR-024](ADR-024.md)), now over any source: a directory, a URL, or the page's own site. A
conversation can't see a different record from an agent's.

**An answer shows how it was reached**: the searches, what each found, what was
linked and how, and the passages given to the model. A citation links its
document, and one that names no source is struck out. The model's text is never
read as markup.

**A site turns it on**, with `search: {talk: {fields: [statement, summary]}}` in
views.yaml: which fields hold a document's short account is the record's to say
([DP-011](../principles.d/DP-011.md)). Without it a site ships none of this. **A reader sets it off** by
sending a message, beside which the page says the size and the host. Only the
weights come from there, pinned by revision; the runtime is served from the
site. Without WebGPU the page says so ([DP-007](../principles.d/DP-007.md)).

## Alternatives considered

- **Summarizing a page of search results.** It answers the search, not the
  reader, and holds no conversation. It was built first and removed.
- **The model chooses what to read**, from the titles found. It kept the right
  document less often than ranking passages from everything found, and cost a
  call (`experiments/talk`).
- **Fusing every search with equal say.** The model's guesses pushed out more
  than they brought in.
- **One prompt that answers or refuses.** Told to refuse when the sources fall
  short, the model refuses what it has just answered. Not told to, it always
  answers. Asked first and alone, it declined three of four questions the
  record doesn't hold, and let most of the others through.
- **An agent loop**, where the model decides which tool to call next. The
  obvious design, and one for a larger model: at 2B each decision is another
  chance to go wrong and another wait.
- **A smaller model** (0.26 to 0.76 GB). On nucleation they invent, repeat the
  notes or garble them. **Gemma 4 E2B** was a little more careful, at 3.1 GB.
- **A hosted API.** Better answers, but it needs a server to hold the key, and
  sends each question to someone else.
- **The CPU, where there is no WebGPU.** Pages can't send the headers a browser
  needs to use more than one thread (R8), and answers would take minutes.

## Consequences

- **It knows few names.** Described in everyday words, double descent, grokking
  and Goodhart's law were not named by the model, so a search for them fails
  unless the reader's words find them. Naming the thing works, and the page
  suggests it.
- **The judge errs both ways.** It declined some questions the record does speak
  to, which is why an answer can be asked for anyway. And it let through "What
  did Kant say about the moral status of robots?", where the model gave Kant a
  later author's argument. The page says that an answer can be wrong, and what
  it cites is one click away.
- **Looking around the results is unproven.** It added none of the documents the
  measurement looked for, which was not made to show what a neighbour adds to
  an answer. It is kept because the owner asked for it and it costs no model call.
- The model reads the message in the browser, and search asks the site for the
  index entries of its words, as any search here does.
- The site of a record that turns this on grows by about 30 MB of runtime.
- The library is a build dependency only. Its Node runtime (294 MB, unused
  here) is replaced in `package.json` by a package already in the tree.
- This record's site turns it on, reading `summary`.
