// src/field-note.js
// The small "i" beside a field's or a relation's name, or a vocabulary's value,
// and the note it opens with what the record says that means (ADR-030).
// The site says where there are notes, whether there is an icon, and what opens
// a note (views.yaml `notes`): resting the pointer on the icon or on the text
// shows it, and a click or a tap on the icon keeps it open. Escape, a click
// elsewhere or scrolling closes it. The note is a popover, so no scrolling
// column cuts it off. One is open at a time.
import { descriptionOf, meaningOf, noteStyle, placeNote } from "./core/describe.js";
import { renderField } from "./core/markdown.js";
import { el } from "./dom.js";

let open = null; // { button, note, pinned, at }: `button` is what it is about, `at` where that was when its note was placed
let timer = 0;

function close() {
  clearTimeout(timer);
  if (!open) return;
  if (open.button.hasAttribute("aria-expanded")) open.button.setAttribute("aria-expanded", "false");
  open.note.remove();
  open = null;
}

const after = (ms, act) => { clearTimeout(timer); timer = setTimeout(act, ms); };
// Long enough to move the pointer from the button into the note, whose codes are links.
const closeSoon = () => { if (open && !open.pinned) after(250, close); else clearTimeout(timer); };

function show(button, html, pinned) {
  close();
  if (!button.isConnected) return; // the reader left the page before the note was due
  const note = el("span", { class: "field-note", popover: "manual", role: "note" });
  note.innerHTML = html; // renderField's output is safe HTML
  button.after(note); // next in reading and tab order
  note.showPopover();
  const at = button.getBoundingClientRect();
  const { left, top } = placeNote(at, note.getBoundingClientRect(),
    { width: document.documentElement.clientWidth, height: innerHeight });
  note.style.left = `${left}px`;
  note.style.top = `${top}px`;
  note.addEventListener("pointerenter", () => clearTimeout(timer));
  note.addEventListener("pointerleave", closeSoon);
  if (button.hasAttribute("aria-expanded")) button.setAttribute("aria-expanded", "true");
  open = { button, note, pinned, at };
}

/** Shows the note while a mouse rests on `node`, after `delay` ms. */
function onHover(node, html, delay) {
  node.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return; // a tap is a click
    if (open?.button === node) clearTimeout(timer);
    else after(delay, () => show(node, html(), false));
  });
  node.addEventListener("pointerleave", closeSoon);
}

/** Gives `node`, already in its parent, a note, as `style` ({icon, open}) says. With an icon, `node` and the icon
 *  share a wrapper, so a line never breaks between them. */
function offer(node, label, html, { icon, open: gestures }) {
  if (gestures.includes("text-hover")) {
    for (const titled of [node, ...node.querySelectorAll("[title]")]) titled.removeAttribute("title"); // the note says more
    node.dataset.noted = ""; // and more than a link's hover text (link-hover.js)
    onHover(node, html, 400); // longer: the pointer crosses text on its way elsewhere
  }
  if (!icon) return;
  const clicks = gestures.includes("icon-click");
  const mark = clicks
    ? el("button", { type: "button", class: "note-mark", "aria-label": `What “${label}” means`, "aria-expanded": "false" }, "i")
    : el("span", { class: "note-mark", "aria-hidden": "true" }, "i"); // nothing to press
  if (gestures.includes("icon-hover")) onHover(mark, html, 120);
  if (clicks) {
    mark.addEventListener("click", () => {
      if (open?.button === mark && open.pinned) close();
      else show(mark, html(), true);
    });
  }
  const both = el("span", { class: "described" });
  node.replaceWith(both);
  both.append(node, mark);
}

/** Gives `node`, which shows the field or relation `name` in `place`, its note, when the record describes the name
 *  and the site offers notes there. In the sidebar every name is a relation. */
export function nameNote(node, manifest, place, scheme, name, label = node.textContent) {
  const said = descriptionOf(manifest, scheme, name);
  const style = said && noteStyle(manifest, place, place === "sidebar" ? "relations" : said.kind);
  if (style) offer(node, label, () => renderField(said.text, manifest.schemes), style);
}

/** Gives each of `field`'s values shown in `box`, which is in `place`, its note, likewise. A value is an element with
 *  `data-value` or `data-term`. Returns how many got one. */
export function valueNotes(box, manifest, place, scheme, field) {
  const style = noteStyle(manifest, place, "values");
  if (!style) return 0;
  const MARK = "[data-value], [data-term]";
  let n = 0;
  for (const node of box.querySelectorAll(MARK)) {
    if (node.parentElement.closest(MARK)) continue; // a pill inside its link: the link is the value
    const value = node.dataset.term ?? node.dataset.value;
    const meaning = meaningOf(manifest, scheme, field, value);
    if (!meaning) continue;
    n += 1;
    offer(node.closest("a") ?? node, value, () => { // the link is the value where it is one: an icon inside it would follow it
      const says = renderField(meaning.text, manifest.schemes);
      const label = meaning.label ? `<strong>${renderField(meaning.label, manifest.schemes)}</strong>: ` : "";
      return `${label}${says}${meaning.code ? ` (${renderField(meaning.code, manifest.schemes)})` : ""}`;
    }, style);
  }
  return n;
}

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !open) return;
  const { button, note } = open;
  const inside = note.contains(document.activeElement);
  close();
  if (inside) button.focus();
});
document.addEventListener("pointerdown", (e) => {
  if (open && !open.note.contains(e.target) && !open.button.contains(e.target)) close();
});
// A scroll closes the note once it has moved the button away from it. The scroll that brought the button into
// view can be reported after the click that opened the note, and moves nothing any more.
document.addEventListener("scroll", () => {
  if (!open) return;
  const { left, top } = open.button.getBoundingClientRect();
  if (Math.abs(top - open.at.top) > 1 || Math.abs(left - open.at.left) > 1) close();
}, { capture: true, passive: true });
window.addEventListener("resize", close);
window.addEventListener("hashchange", close);
