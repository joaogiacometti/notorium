// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import {
  sanitizeBookCss,
  sanitizeBookMarkup,
} from "@/components/epubs/epub-sanitize";

const XHTML = "application/xhtml+xml";

function chapter(body: string, head = ""): string {
  return `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>One</title>${head}</head><body>${body}</body></html>`;
}

function parse(markup: string, type: DOMParserSupportedType = XHTML) {
  return new DOMParser().parseFromString(markup, type);
}

describe("sanitizeBookMarkup", () => {
  it("removes scripts, handlers, and script URLs but keeps the text", () => {
    const doc = parse(
      sanitizeBookMarkup(
        chapter(
          '<p onclick="steal()">Call me <a href="javascript:steal()">Ishmael</a>.</p><script>steal()</script><img src="blob:x" onerror="steal()" alt="whale"/>',
        ),
        XHTML,
      ),
    );

    expect(doc.querySelector("script")).toBeNull();
    expect(doc.querySelector("[onclick], [onerror]")).toBeNull();
    expect(doc.querySelector("a")?.hasAttribute("href")).toBe(false);
    expect(doc.body.textContent).toBe("Call me Ishmael.");
    expect(doc.querySelector("img")?.getAttribute("src")).toBe("blob:x");
  });

  it("removes frames, embeds, forms, and refresh redirects", () => {
    const doc = parse(
      sanitizeBookMarkup(
        chapter(
          '<iframe src="https://x.test"></iframe><object data="x.swf"></object><embed src="x"/><form action="https://x.test"><input/></form><p>Kept</p>',
          '<meta http-equiv="refresh" content="0;url=https://x.test"/><base href="https://x.test/"/>',
        ),
        XHTML,
      ),
    );

    expect(
      doc.querySelector("iframe, object, embed, form, meta, base"),
    ).toBeNull();
    expect(doc.body.textContent).toBe("Kept");
  });

  it("drops remote resources but keeps links to websites", () => {
    const doc = parse(
      sanitizeBookMarkup(
        chapter(
          '<img src="https://tracker.test/pixel.gif" alt=""/><img srcset="blob:a 1x, //cdn.test/b.png 2x" alt=""/><p style="background: url(https://x.test/bg.png)">Text</p><a href="https://example.com">site</a>',
          '<link rel="stylesheet" href="https://fonts.test/a.css"/><link rel="prefetch" href="blob:y"/><style>@import "https://x.test/a.css"; p { color: red }</style>',
        ),
        XHTML,
      ),
    );

    const images = doc.querySelectorAll("img");
    expect(images[0].hasAttribute("src")).toBe(false);
    expect(images[1].hasAttribute("srcset")).toBe(false);
    expect(doc.querySelector("p")?.getAttribute("style")).not.toContain(
      "x.test",
    );
    expect(doc.querySelector("link")).not.toBeNull();
    expect(doc.querySelector("link")?.hasAttribute("href")).toBe(false);
    expect(doc.querySelectorAll("link")).toHaveLength(1);
    expect(doc.querySelector("style")?.textContent).toBe(" p { color: red }");
    expect(doc.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com",
    );
  });

  it("cleans a chapter that is not valid XHTML as HTML", () => {
    const cleaned = sanitizeBookMarkup(
      "<html><body><p>Unclosed<br><script>steal()</script></body></html>",
      XHTML,
    );

    expect(cleaned).not.toContain("<script");
    expect(parse(cleaned, "text/html").body.textContent).toBe("Unclosed");
  });

  it("cleans SVG documents", () => {
    const cleaned = sanitizeBookMarkup(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="steal()"><script>steal()</script><image href="https://x.test/a.png"/></svg>',
      "image/svg+xml",
    );
    const doc = parse(cleaned, "image/svg+xml");

    expect(doc.documentElement.hasAttribute("onload")).toBe(false);
    expect(doc.querySelector("script")).toBeNull();
    expect(doc.querySelector("image")?.hasAttribute("href")).toBe(false);
  });

  it("removes SVG animations that rewrite links", () => {
    const cleaned = sanitizeBookMarkup(
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="#n"><set attributeName="href" to="javascript:steal()"/><animate attributeName="opacity" to="0"/>Note</a></svg>',
      "image/svg+xml",
    );
    const doc = parse(cleaned, "image/svg+xml");

    expect(doc.querySelector("set")).toBeNull();
    expect(doc.querySelector("animate")).not.toBeNull();
    expect(doc.querySelector("a")?.getAttribute("href")).toBe("#n");
  });
});

describe("sanitizeBookCss", () => {
  it("removes remote imports and urls but keeps packed ones", () => {
    expect(
      sanitizeBookCss(
        '@import url("https://x.test/a.css"); h1 { background: url(\'//x.test/b.png\') } h2 { background: url("blob:c") }',
      ),
    ).toBe(' h1 { background: none } h2 { background: url("blob:c") }');
  });

  it("removes image sets that load from other hosts", () => {
    expect(
      sanitizeBookCss(
        'p { background-image: image-set("https://x.test/a.png" 1x) } q { background-image: image-set(url("blob:c") 1x, "blob:d" 2x) }',
      ),
    ).toBe(
      'p { background-image: none } q { background-image: image-set(url("blob:c") 1x, "blob:d" 2x) }',
    );
  });
});
