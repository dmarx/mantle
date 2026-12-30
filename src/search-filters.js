// src/search-filters.js
// The menus search results are filtered with (ADR-032): one per field views.yaml's `search.filters`
// names, each a list of the field's values to tick any number of. A tick searches again at once,
// which draws the page anew, so the menu that was open is opened again where it was.
import { el } from "./dom.js";

const FIND_FROM = 12; // a menu longer than this has a box to narrow it by
let kept = null; // the open menu, for the page that replaces this one: {field, value, scroll, find}

/** `filters` as the menus they are, over `picked` ({field: [value, …]}); `go` is given the next `picked`. */
export function filterMenus(filters, picked, go) {
  return filters.filter((f) => f.values.length).map((f) => {
    const on = picked[f.field] ?? [];
    const set = (values) => {
      const { [f.field]: _, ...rest } = picked;
      go(values.length ? { ...rest, [f.field]: values } : rest);
    };
    const names = f.values.filter((v) => on.includes(v.value)).map((v) => v.label);
    const menu = el("details", { class: "filter", "data-filter": f.field, name: "search-filter" });
    menu.append(el("summary", {}, `${f.label}: ${!names.length ? "all" : names.length > 2 ? `${names.length} picked` : names.join(", ")}`));
    menu.classList.toggle("on", names.length > 0);
    const box = el("div", { class: "values", role: "group", "aria-label": f.label });
    const list = el("ul");
    for (const v of f.values) {
      const tick = el("input", { type: "checkbox", value: v.value });
      tick.checked = on.includes(v.value);
      tick.addEventListener("change", () => {
        kept = { field: f.field, value: v.value, scroll: list.scrollTop, find: find?.value ?? "" };
        // In the menu's order, so one choice of values has one address.
        set(f.values.map((x) => x.value).filter((x) => (x === v.value ? tick.checked : on.includes(x))));
      });
      const label = el("label", v.label === v.value ? {} : { title: v.value });
      label.append(tick, el("span", {}, v.label), el("span", { class: "muted" }, v.n.toLocaleString()));
      const li = el("li");
      li.append(label);
      list.append(li);
    }
    const find = f.values.length > FIND_FROM ? el("input", { type: "search", placeholder: "Narrow the list", "aria-label": `Narrow the list of ${f.label}` }) : null;
    const narrow = () => {
      const wanted = find.value.trim().toLowerCase();
      f.values.forEach((v, i) => { list.children[i].hidden = !`${v.label} ${v.value}`.toLowerCase().includes(wanted); });
    };
    find?.addEventListener("input", narrow);
    const clear = el("button", { type: "button", class: "clear" }, "Clear");
    clear.disabled = !names.length;
    clear.addEventListener("click", () => { kept = null; set([]); });
    box.append(...(find ? [find] : []), list, clear);
    menu.append(box);
    menu.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      menu.open = false;
      menu.firstChild.focus();
    });
    if (kept?.field === f.field) {
      if (find) { find.value = kept.find; narrow(); }
      menu.open = true;
    }
    return menu;
  });
}

/** Once the menus are on the page: put the reader back where they ticked. */
export function restoreFilter() {
  const was = kept;
  kept = null;
  if (!was) return;
  const list = document.querySelector(`details.filter[data-filter="${CSS.escape(was.field)}"] ul`);
  if (!list) return;
  list.querySelector(`input[value="${CSS.escape(was.value)}"]`)?.focus({ preventScroll: true });
  list.scrollTop = was.scroll;
}

// A click anywhere else closes a menu, as it does a select.
document.addEventListener("pointerdown", (e) => {
  for (const menu of document.querySelectorAll("details.filter[open]")) if (!menu.contains(e.target)) menu.open = false;
});
