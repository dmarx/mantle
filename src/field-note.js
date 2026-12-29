// src/field-note.js
// The small "i" beside a field's or a relation's name, and the note it opens
// with what the record's configuration says the name means (ADR-030).
// Resting the pointer on it shows the note, and a click or a tap keeps the note
// open; Escape, a click elsewhere or scrolling closes it. The note is a
// popover, so no scrolling column cuts it off. One is open at a time.
import { descriptionOf, placeNote } from "./core/describe.js";
import { renderField } from "./core/markdown.js";
import { el } from "./dom.js";

let open = null; // { button, note, pinned, at }: `at` is where the button was when its note was placed
let timer = 0;

function close() {
  clearTimeout(timer);
  if (!open) return;
  open.button.setAttribute("aria-expanded", "false");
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
  button.setAttribute("aria-expanded", "true");
  open = { button, note, pinned, at };
}

/** What marks `field`, shown as `label`, as described: [the button], or [] when the record doesn't describe it. */
export function fieldNote(manifest, scheme, field, label = field) {
  const text = descriptionOf(manifest, scheme, field);
  if (!text) return [];
  const button = el("button", { type: "button", class: "about", "aria-label": `What “${label}” means`, "aria-expanded": "false" }, "i");
  const html = () => renderField(text, manifest.schemes);
  const mine = () => open?.button === button;
  button.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return; // a tap is a click
    if (mine()) clearTimeout(timer);
    else after(120, () => show(button, html(), false));
  });
  button.addEventListener("pointerleave", closeSoon);
  button.addEventListener("click", () => {
    if (mine() && open.pinned) close();
    else show(button, html(), true);
  });
  return [button];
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
