// tests/safe-html.test.js
// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { followAnchors, safeFragment, slugOf } from "../src/safe-html.js";

const SITE = { path: "docs/README.md", source: "https://github.com/o/r/blob/HEAD/", images: ["docs/a b.png", "logo.svg"], base: "https://site.example/data/images/" };
const show = (text, at = {}) => {
  const div = document.createElement("div");
  div.append(safeFragment(text, ["ADR"], { ...SITE, ...at }));
  return div;
};

describe("a body as the page shows it", () => {
  it("shows its HTML, with markdown inside it", () => {
    const page = show('<div align="center">\n<h1>Name</h1>\n\n**bold** <!-- not this --> <br>\n\n</div>\n\nafter');
    expect(page.querySelector("div[align=center] h1").textContent).toBe("Name");
    expect(page.querySelector("div[align=center] strong").textContent).toBe("bold");
    expect(page.textContent).not.toContain("not this");
  });

  it("drops what runs, restyles, asks or answers to a name", () => {
    const page = show('<script>alert(1)</script><style>body{display:none}</style><iframe src="https://x.example"></iframe>\n'
      + '<p onclick="alert(1)" style="position:fixed" id="search" class="x">kept</p>\n<form action="https://x.example"><input name="q"></form>\n'
      + '<a href="javascript:alert(1)">bad</a> <a href=" java\nscript:alert(1)">bad</a> <img src="logo.svg" onerror="alert(1)">\n<svg onload="alert(1)"></svg>\n\n[md](javascript:alert(1))');
    expect(page.querySelector("script, style, iframe, form, input, svg")).toBe(null);
    for (const node of page.querySelectorAll("*")) {
      for (const { name, value } of node.attributes) {
        expect(name).not.toMatch(/^on|^style$|^id$|^name$/);
        expect(value).not.toMatch(/script:/i);
      }
    }
    expect(page.textContent).toContain("kept");
  });

  it("shows a tag that formats nothing as it was written", () => {
    const page = show('<document> and run <name> or <short title>, then <kbd>x</kbd>\n\n<n> per line\n\n<author>\n\nif a<n and n>d');
    expect(page.textContent).toContain("<document> and run <name> or <short title>, then x");
    for (const said of ["<n> per line", "<author>", "if a<n and n>d"]) expect(page.textContent).toContain(said);
    expect(page.querySelector("kbd").textContent).toBe("x");
    expect(show("<details>\n<summary>More</summary>\n\n<path>/x\n\n</details>").querySelector("details").textContent).toContain("<path>/x");
  });

  it("keeps the image of a picture", () => {
    const page = show('<picture><source srcset="dark.svg"><img src="../logo.svg"></picture>');
    expect(page.querySelectorAll("img").length).toBe(1);
    expect(page.textContent.trim()).toBe("");
  });

  it("reads a composed page's links from the repository's root", () => {
    const page = show("![l](logo.svg) [f](scratch/a.md)", { path: "" });
    expect(page.querySelector("img").src).toBe("https://site.example/data/images/logo.svg");
    expect(page.querySelector("a").href).toBe("https://github.com/o/r/blob/HEAD/scratch/a.md");
  });

  it("reads links from where the file is", () => {
    const href = (text, at) => show(text, at).querySelector("a").getAttribute("href");
    for (const link of ["[x](../src/a.js)", '<a href="../src/a.js">x</a>']) expect(href(link)).toBe("https://github.com/o/r/blob/HEAD/src/a.js");
    expect(href('<a href="../record/ADR-001.md">x</a> ')).toBe("https://github.com/o/r/blob/HEAD/record/ADR-001.md");
    expect(href("[x](../record/ADR-001.md)")).toBe("#/doc/ADR-001");
    expect(href("see ADR-002")).toBe("#/doc/ADR-002");
    expect(href("[x](https://example.com/)")).toBe("https://example.com/");
    expect(href("[x](#/list)")).toBe("#/list");
    expect(show('<a href="a.md">x</a>', { source: null }).querySelector("a").hasAttribute("href")).toBe(false);
  });

  it("shows the images published beside it, and names the rest", () => {
    const page = show('![A](a%20b.png) <img src="../logo.svg" width="40"> ![Badge](https://x.example/b.svg) ![Gone](gone.png)');
    expect([...page.querySelectorAll("img")].map((i) => i.src)).toEqual(["https://site.example/data/images/docs/a%20b.png", "https://site.example/data/images/logo.svg"]);
    expect([...page.querySelectorAll(".unpublished")].map((s) => s.textContent)).toEqual(["Badge", "Gone"]);
  });

  it("goes to its own sections", () => {
    const page = show("[to](#what-its-for)\n\n## What it's for?");
    let gone = null;
    page.querySelector("h2").scrollIntoView = function () { gone = this.textContent; };
    followAnchors(page);
    const click = new window.MouseEvent("click", { bubbles: true, cancelable: true });
    page.querySelector("a").dispatchEvent(click);
    expect([gone, click.defaultPrevented]).toEqual(["What it's for?", true]);
    expect(slugOf("Citing & `code_x`")).toBe("citing--code_x");
  });
});
