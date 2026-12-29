// src/field-note.js
// The small "i" beside a field's or a relation's name, or a vocabulary's value,
// and the note it opens with what the record says that means (ADR-030).
// Resting the pointer on it shows the note, and a click or a tap keeps the note
// open; Escape, a click elsewhere or scrolling closes it. The note is a
// popover, so no scrolling column cuts it off. One is open at a time.
import { descriptionOf, meaningOf, placeNote } from "./core/describe.js";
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

function noteButton(label, html) {
  const button = el("button", { type: "button", class: "about", "aria-label": `What “${label}” means`, "aria-expanded": "false" }, "i");
  onHover(button, html, 120);
  button.addEventListener("click", () => {
    if (open?.button === button && open.pinned) close();
    else show(button, html(), true);
  });
  return button;
}

/** What marks `field`, shown as `label`, as described: [the button], or [] when the record doesn't describe it. */
export function fieldNote(manifest, scheme, field, label = field) {
  const text = descriptionOf(manifest, scheme, field);
  return text ? [noteButton(label, () => renderField(text, manifest.schemes))] : [];
}

/** Notes what each of `field`'s values shown in `box` means. A value is an element with `data-value` or
 *  `data-term`. Each gets a button after it, or with `quiet` (a list, where a button in every cell would drown
 *  the values) shows its note when hovered. Returns how many the record describes. */
export function valueNotes(box, manifest, scheme, field, { quiet = false } = {}) {
  const MARK = "[data-value], [data-term]";
  let n = 0;
  for (const node of box.querySelectorAll(MARK)) {
    if (node.parentElement.closest(MARK)) continue; // a pill inside its link: the link is the value
    const value = node.dataset.term ?? node.dataset.value;
    const meaning = meaningOf(manifest, scheme, field, value);
    if (!meaning) continue;
    n += 1;
    const html = () => {
      const says = renderField(meaning.text, manifest.schemes);
      const label = meaning.label ? `<strong>${renderField(meaning.label, manifest.schemes)}</strong>: ` : "";
      return `${label}${says}${meaning.code ? ` (${renderField(meaning.code, manifest.schemes)})` : ""}`;
    };
    if (quiet) {
      for (const titled of [node, ...node.querySelectorAll("[title]")]) titled.removeAttribute("title"); // the note says more
      onHover(node, html, 400); // longer: the pointer crosses a list's cells on its way elsewhere
    } else {
      const both = el("span", { class: "described" }); // so a line never breaks between a value and its button
      node.replaceWith(both);
      both.append(node, noteButton(value, html));
    }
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
