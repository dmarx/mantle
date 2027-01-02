// templates/talk.jsx
// A conversation with the record (#/talk), on a site whose views.yaml has `search.talk`. To change it, copy this file
// into your repository and name the copy in views.yaml, `templates: {talk: PATH}`. It imports only "mantle" and React,
// so the copy works as it is. The conversation outlives the page: a reader follows a citation and comes back to it.
// To add to it rather than change it, import it from "mantle/pages/talk" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// useTalk() gives:
//   title     the record's
//   ask       a question to begin with, or ""
//   model     what answers: {name, host, available, gb, loaded, error}; null until the browser has said what it can
//             run. `available` is false in a browser without WebGPU, and `loaded` true once it is downloaded
//   running   whether an answer is being made
//   send(question), stop(), restart(), writeAnyway(id)
//   turns     [{id, question, state, status, …}]; `state` is working, done, stopped or error, `status` what it is at
//     answer             its paragraphs, each a list of text, {code} where it cites an entry, and {unknown: n} where it
//                        cites a source it wasn't given; null before there is one
//     searches           what was searched for, a list of text; null before it is known, as are these three:
//     found, linked      [{code, title}], and those linked to them, with `via`: [{code, reading}]
//     read, sources      how many were read, and the passages the model was given: [{code, title, passages: [{heading, text}]}]
//     closest            when what was read doesn't say: [{code, title}] that come closest; null otherwise
//     unwritten, written   whether an answer could be written from them anyway, and that answer, as `answer` is
import { Fragment, useEffect, useRef } from "react";
import { EntryLink, useTalk } from "mantle";

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const Named = ({ code, title }) => <><EntryLink code={code} />{title && <> <span className="doc-title">{title}</span></>}</>;

const Written = ({ paragraphs }) => paragraphs.map((p, i) => (
  <p key={i}>{p.map((part, j) => {
    if (typeof part === "string") return part;
    if (part.code) return <span key={j} className="cite">[<EntryLink code={part.code} />]</span>;
    return <span key={j} className="unknown" title="The model cited a source it wasn't given">[{part.unknown}]</span>;
  })}</p>
));

function Closest({ id, found, closest, unwritten, written }) {
  const { writeAnyway } = useTalk();
  return (
    <>
      {found.length ? (
        <>
          <p>The record does not seem to say. Naming what you're after may help, if it has a name. The closest it comes:</p>
          <ul>{closest.map((d) => <li key={d.code}><Named {...d} /></li>)}</ul>
        </>
      ) : <p>No search of the record found anything for that.</p>}
      {unwritten && <button type="button" className="quiet" onClick={() => writeAnyway(id)}>Write an answer from these anyway</button>}
      {written && <><p className="note">Written anyway, so check it against what it cites:</p><div><Written paragraphs={written} /></div></>}
    </>
  );
}

// How an answer was reached, filled in as it goes: the searches, what they found, and what was read.
function Trace({ searches, found, linked, read, sources }) {
  if (!searches) return null;
  const said = [count(searches.length, "search", "searches"), found && `${found.length} found, ${linked.length} linked to them`, sources && `${read} read, ${sources.length} used`];
  return (
    <details className="trace">
      <summary>{said.filter(Boolean).join(" · ")}</summary>
      <h3>Searched for</h3>
      <ul>{searches.map((q, i) => <li key={i}>{q}</li>)}</ul>
      {found && <><h3>Found</h3><ul>{found.map((d) => <li key={d.code}><Named {...d} /></li>)}</ul></>}
      {linked.length > 0 && (
        <>
          <h3>Linked to what was found</h3>
          <ul>{linked.map((d) => (
            <li key={d.code}><Named {...d} /> ({d.via.map((v) => `${v.reading ? `${v.reading.replaceAll("_", " ")} ` : ""}${v.code}`).join(", ")})</li>
          ))}</ul>
        </>
      )}
      {sources && (
        <>
          <h3>Passages given to the model</h3>
          {sources.map((s, i) => (
            <details key={i}>
              <summary>[{i + 1}] {s.title}</summary>
              {s.passages.map((p, j) => <blockquote key={j}>{p.heading ? `${p.heading}: ${p.text}` : p.text}</blockquote>)}
            </details>
          ))}
        </>
      )}
    </details>
  );
}

function Turns() {
  const { turns } = useTalk();
  const list = useRef(null);
  const before = useRef(turns.length);
  useEffect(() => {
    if (turns.length > before.current) list.current.lastElementChild.scrollIntoView?.({ block: "nearest" });
    before.current = turns.length;
  }, [turns.length]);
  return (
    <ol className="turns" aria-label="The conversation" ref={list}>{turns.map((t) => (
      <li key={t.id} data-state={t.state}>
        <p className="question">{t.question}</p>
        <p className="note" role="status">{t.status}</p>
        <div className="answer" aria-live="polite">{t.closest ? <Closest {...t} /> : t.answer && <Written paragraphs={t.answer} />}</div>
        <Trace {...t} />
      </li>
    ))}</ol>
  );
}

function Model() {
  const { model } = useTalk();
  const say = () => {
    if (!model) return "";
    if (model.error) return `Answers are not available: ${model.error}`;
    if (!model.available) return "Answers are written in your browser, which needs WebGPU, and this browser doesn't offer it. Search still works.";
    return `${model.name}, a small language model, runs in your browser, not on a server. ${model.loaded ? "" : `Your first message downloads it, ${model.gb} GB from ${model.host}; your browser may keep it for next time. `}It can be wrong, so check what it cites.`;
  };
  return <p className="note talk-note">{say()}</p>;
}

function Box() {
  const { ask, model, running, turns, send, stop, restart } = useTalk();
  const box = useRef(null);
  const submit = (e) => {
    e.preventDefault();
    if (running) { stop(); return; }
    const question = box.current.value.trim();
    if (!question || !model?.available) return;
    box.current.value = "";
    send(question);
  };
  const enter = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!running) submit(e);
  };
  return (
    <form className="talk" onSubmit={submit}>
      <textarea name="message" rows={2} placeholder="Ask the record something" aria-label="Your message" defaultValue={ask} ref={box} onKeyDown={enter} />
      <button disabled={!model?.available}>{running ? "Stop" : "Ask"}</button>
      <button type="button" className="quiet" hidden={!turns.length || running} onClick={() => { restart(); box.current.focus(); }}>Start over</button>
    </form>
  );
}

export default function Talk() {
  return (
    <>
      <h1>Talk to {useTalk().title}</h1>
      <p className="blurb">Ask in your own words. Each answer is written from what a search of the record finds and the documents linked to it, and cites them.</p>
      <Turns />
      <Box />
      <Model />
    </>
  );
}
