// templates/list.jsx
// The list of one kind of entry (#/list/KIND). To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {list: PATH}`. It imports only "mantle" and React, so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/list" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// Which columns and filters a list has is views.yaml's to say, and needs no copy.
//
// Each row is an entry, so inside <Entry of={row}> mantle's components are about it: <Field name="status"/> is a cell.
// <Label of={column}/> is a column's name, which sorts by it, and <Pager/> leads to the rest of the list.
//
// useList() gives:
//   title, scheme, blurb
//   total, page, pages, previous, next   how many entries, and the addresses of the pages either side, or null
//   all       no filter: {n, href, picked}
//   filters   [{field, label, values: [{value, label, blurb, n, href, picked}]}]
//   columns   [{name, label, sort, sorted}]; `sort` is the address of the list sorted by it, or null, and `sorted`
//             is "asc" or "desc" on the column the list is in the order of
//   go(href)  to another of these addresses, for a menu
//   rows      [{code, title, scheme, kind, fields: [{name, label, value}]}], a field per column
import { Fragment } from "react";
import { Entry, Field, Label, Pager, useList } from "mantle";

/** @type {Record<string, "ascending" | "descending">} */
const ORDER = { asc: "ascending", desc: "descending" };

function Filter() {
  const { all, filters, go } = useList();
  const picked = filters.flatMap((f) => f.values).find((v) => v.picked) ?? all;
  return (
    <label>Show <select id="filter" aria-label="Filter" defaultValue={picked.href} onChange={(e) => go(e.target.value)}>
      <option value={all.href}>All ({all.n})</option>
      {filters.map((f) => (
        <optgroup key={f.field} label={f.label}>{f.values.map((v) => <option key={v.value} value={v.href}>{`${v.label} · ${v.n}`}</option>)}</optgroup>
      ))}
    </select></label>
  );
}

// What the filter values mean, as luria's own index prints its status legend.
function Legend() {
  const described = useList().filters.filter((f) => f.values.some((v) => v.blurb));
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

export default function List() {
  const { title, scheme, blurb, filters, columns, rows } = useList();
  return (
    <>
      <h1>{title} <span className="code">{scheme}</span></h1>
      <p className="blurb">{blurb}</p>
      <div className="toolbar">
        {filters.length > 0 && <Filter />}
        <Legend />
      </div>
      <Pager />
      <table>
        <thead><tr>{columns.map((c) => <th key={c.name} scope="col" aria-sort={c.sort ? ORDER[c.sorted] ?? "none" : undefined}><Label of={c} /></th>)}</tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.code} data-code={row.code}>
            <Entry of={row}>{columns.map((c) => <td key={c.name} className={c.name === "code" ? "code" : undefined}><Field name={c.name} /></td>)}</Entry>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}
