// src/search-filters.jsx
// The menus search results are filtered with (ADR-032): one per field views.yaml's `search.filters`
// names, each a list of the field's values to tick any number of. A tick searches again at once.
import { useEffect, useRef, useState } from "react";

const FIND_FROM = 12; // a menu longer than this has a box to narrow it by

/** One menu. `on` is the values picked in it; `set` is given the next ones. */
function Filter({ filter: { field, label, values }, on, set }) {
  const menu = useRef(null);
  const [find, setFind] = useState("");
  // A click anywhere else closes a menu, as it does a select.
  useEffect(() => {
    const outside = (e) => { if (!menu.current.contains(e.target)) menu.current.open = false; };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const names = values.filter((v) => on.includes(v.value)).map((v) => v.label);
  const close = () => { menu.current.open = false; menu.current.querySelector("summary").focus(); };
  // In the menu's order, so one choice of values has one address.
  const tick = (value, ticked) => set(values.map((v) => v.value).filter((v) => (v === value ? ticked : on.includes(v))));
  const wanted = find.trim().toLowerCase();
  return (
    <details ref={menu} className={names.length ? "filter on" : "filter"} data-filter={field} name="search-filter"
      onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <summary>{label}: {!names.length ? "all" : names.length > 2 ? `${names.length} picked` : names.join(", ")}</summary>
      <div className="values" role="group" aria-label={label}>
        {values.length > FIND_FROM && (
          <input type="search" placeholder="Narrow the list" aria-label={`Narrow the list of ${label}`} value={find} onChange={(e) => setFind(e.target.value)} />
        )}
        <ul>
          {values.map((v) => (
            <li key={v.value} hidden={!`${v.label} ${v.value}`.toLowerCase().includes(wanted)}>
              <label title={v.label === v.value ? undefined : v.value}>
                <input type="checkbox" value={v.value} checked={on.includes(v.value)} onChange={(e) => tick(v.value, e.target.checked)} />
                <span>{v.label}</span><span className="muted">{v.n.toLocaleString()}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className="clear" disabled={!names.length} onClick={() => { close(); set([]); }}>Clear</button>
      </div>
    </details>
  );
}

/** `filters` as menus, over `picked` ({field: [value, …]}); `go` is given the next `picked`. */
export function Filters({ filters, picked, go }) {
  return filters.filter((f) => f.values.length).map((f) => (
    <Filter key={f.field} filter={f} on={picked[f.field] ?? []} set={(values) => {
      const { [f.field]: _, ...rest } = picked;
      go(values.length ? { ...rest, [f.field]: values } : rest);
    }} />
  ));
}
