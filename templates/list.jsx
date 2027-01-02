// templates/list.jsx
// The list of one kind of document (#/list/KIND). To change it, copy this file into your repository and name the
// copy in views.yaml, `templates: {list: PATH}`. It imports only "mantle" and React, so the copy works as it is.
// Which columns and filters a list has is views.yaml's to say, and needs no copy.
//
// It is given, as props (a node is what mantle has drawn, to place: `{cell.value}`):
//   title, scheme, blurb
//   total, page, pages, previous, next   how many documents, and the addresses of the pages either side, or null
//   all       no filter: {n, href, picked}
//   filters   [{field, label, values: [{value, label, blurb, n, href, picked}]}]
//   columns   [{name, label, sort, sorted}]; `label` is a node, which sorts by the column where `sort` is not null;
//             `sorted` is "asc" or "desc" on the column the list is in the order of
//   rows      [{code, cells: [{name, value, raw}]}], a cell per column; `value` is a node
import { Fragment } from "react";

const ORDER = { asc: "ascending", desc: "descending" };

function Filter({ all, filters }) {
  const picked = filters.flatMap((f) => f.values).find((v) => v.picked) ?? all;
  return (
    <label>Show <select id="filter" aria-label="Filter" defaultValue={picked.href} onChange={(e) => { location.hash = e.target.value; }}>
      <option value={all.href}>All ({all.n})</option>
      {filters.map((f) => (
        <optgroup key={f.field} label={f.label}>{f.values.map((v) => <option key={v.value} value={v.href}>{`${v.label} · ${v.n}`}</option>)}</optgroup>
      ))}
    </select></label>
  );
}

// What the filter values mean, as luria's own index prints its status legend.
function Legend({ filters }) {
  const described = filters.filter((f) => f.values.some((v) => v.blurb));
  if (!described.length) return null;
  return (
    <details className="legend">
      <summary>What the values mean</summary>
      {described.map((f) => (
        <Fragment key={f.field}>
          <h3>{f.label}</h3>
          <dl>{f.values.map((v) => <Fragment key={v.value}><dt>{v.label}</dt><dd>{v.blurb}</dd></Fragment>)}</dl>
        </Fragment>
      ))}
    </details>
  );
}

export default function List({ title, scheme, blurb, total, page, pages, previous, next, all, filters, columns, rows }) {
  return (
    <>
      <h1>{title} <span className="code">{scheme}</span></h1>
      <p className="blurb">{blurb}</p>
      <div className="toolbar">
        {filters.length > 0 && <Filter all={all} filters={filters} />}
        <Legend filters={filters} />
      </div>
      <nav id="pages" aria-label="Pages">
        {previous && <a href={previous} rel="prev">Previous</a>}
        <span role="status">{total ? ` Page ${page} of ${pages} · ${total} documents ` : " No documents "}</span>
        {next && <a href={next} rel="next">Next</a>}
      </nav>
      <table>
        <thead><tr>{columns.map((c) => <th key={c.name} scope="col" aria-sort={c.sort ? ORDER[c.sorted] ?? "none" : undefined}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.code} data-code={r.code}>{r.cells.map((c) => <td key={c.name} className={c.name === "code" ? "code" : undefined}>{c.value}</td>)}</tr>
        ))}</tbody>
      </table>
    </>
  );
}
