// src/link-hover.js
// The text shown when the pointer rests on a link to a document, or the
// keyboard reaches one (views.yaml `hover`, ADR-027). One listener serves every
// such link (`a[data-doc]`) wherever and whenever it is put on the page: prose,
// a table, the sidebar, a note. The box is a popover, so no scrolling column
// cuts it off, and it is the page's own, since the browser's tooltip waits for
// the pointer to stop and is easily missed.
import { placeNote } from "./core/describe.js";
import { hoverTexts } from "./core/hover.js";
import { el } from "./dom.js";

const DELAY = 120; // the pointer crosses links on its way elsewhere

/** Shows links' hover text, read through `rows`. Returns `{load}`, which reads that of the links in a node ahead of time. */
export function linkHovers(rows) {
  const texts = hoverTexts(rows);
  const box = el("div", { class: "field-note link-hover", id: "link-hover", role: "tooltip", popover: "manual" });
  document.body.append(box);
  let on = null; // the link being pointed at
  let top0 = 0; // where it was when its text was placed
  let timer = 0;

  function close() {
    clearTimeout(timer);
    on?.removeAttribute("aria-describedby");
    on = null;
    if (box.matches(":popover-open")) box.hidePopover();
  }

  /** Shows `link`'s text by the line of it that `y` is on, for a link can be broken over two. */
  async function show(link, y) {
    const text = await texts.of(link.dataset.doc).catch(() => null); // a page left without its hover text is still a page
    if (!text || on !== link || !link.isConnected) return;
    const lines = [...link.getClientRects()];
    if (!lines.length) return;
    box.textContent = text;
    box.showPopover();
    const at = lines.find((r) => y >= r.top && y <= r.bottom) ?? lines[0];
    const { left, top } = placeNote(at, box.getBoundingClientRect(), { width: document.documentElement.clientWidth, height: innerHeight }, 6);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    top0 = link.getBoundingClientRect().top;
    link.setAttribute("aria-describedby", box.id);
  }

  // A link whose own text opens a note (field-note.js) says more there.
  const linkOf = (target) => {
    const link = target instanceof Element ? target.closest("a[data-doc]") : null;
    return link && !link.closest("[data-noted]") ? link : null;
  };
  document.addEventListener("pointerover", (e) => {
    const link = e.pointerType === "touch" ? null : linkOf(e.target);
    if (link === on) return;
    close();
    if (!link) return;
    on = link;
    timer = setTimeout(() => show(link, e.clientY), DELAY);
  });
  document.documentElement.addEventListener("pointerleave", close);
  document.addEventListener("focusin", (e) => {
    const link = linkOf(e.target);
    if (!link?.matches(":focus-visible")) return;
    close();
    on = link;
    show(link, NaN);
  });
  document.addEventListener("focusout", close);
  document.addEventListener("pointerdown", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  // The scroll that brought a link into view for the keyboard is reported after its text is placed, and moves nothing any more.
  document.addEventListener("scroll", () => {
    if (on && box.matches(":popover-open") && Math.abs(on.getBoundingClientRect().top - top0) > 1) close();
  }, { capture: true, passive: true });
  window.addEventListener("resize", close);
  window.addEventListener("hashchange", close);

  return {
    /** How many documents the links in `root` name, once their texts are in. */
    async load(root) {
      const codes = [...new Set([...root.querySelectorAll("a[data-doc]")].map((a) => a.dataset.doc))];
      if (codes.length) await texts.load(codes);
      return codes.length;
    },
  };
}
