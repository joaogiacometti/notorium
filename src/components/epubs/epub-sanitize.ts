/**
 * A second line of defense for book content, after the app's Content
 * Security Policy (src/lib/server/content-security-policy.ts): EPUB chapters
 * are HTML from anywhere, so scripts and the ways they can be triggered are
 * removed before a chapter reaches its frame, and so is every request to a
 * remote host. Books keep everything packed inside them: foliate-js has
 * already pointed those references at `blob:` URLs by the time this runs.
 */

// Elements that run code, embed other documents, or redirect the frame.
const REMOVED_ELEMENTS = [
  "script",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "portal",
  "base",
  "meta[http-equiv]",
  "form",
].join(",");

const RESOURCE_ATTRIBUTES = ["src", "srcset", "poster", "data", "background"];
const LINK_ATTRIBUTES = ["href", "xlink:href", "action", "formaction"];
const SCRIPT_URL = /^(?:javascript|vbscript|data:text\/html)/i;
const REMOTE_URL = /^(?:[a-z][a-z\d+.-]*:)?\/\//i;
const REMOTE_CSS_URL =
  /url\(\s*(["']?)\s*(?:(?:https?|ftp):)?\/\/[^)]*?\1\s*\)/gi;
const REMOTE_CSS_IMPORT =
  /@import\s+(?:url\(\s*)?(["']?)\s*(?:(?:https?|ftp):)?\/\/[^;]*;?/gi;
// `image-set()` also takes bare strings, which `url()` matching misses.
const CSS_IMAGE_SET = /(?:-webkit-)?image-set\((?:[^()]|\([^()]*\))*\)/gi;
const REMOTE_CSS_STRING = /["']\s*(?:(?:https?|ftp):)?\/\//i;
// SVG animations can rewrite a link after cleaning, e.g. to `javascript:`.
const LINK_ANIMATIONS = "animate, set";

const MARKUP_TYPES = new Set([
  "application/xhtml+xml",
  "text/html",
  "image/svg+xml",
]);

/** Whether a book resource of this media type is markup or CSS this cleans. */
export function isSanitizedBookType(mediaType: string): boolean {
  return MARKUP_TYPES.has(mediaType) || mediaType === "text/css";
}

/**
 * Removes remote `url()` and `@import` references from book CSS.
 * @example sanitizeBookCss("a { background: url(https://x.test/a.png) }"); // "a { background: none }"
 */
export function sanitizeBookCss(css: string): string {
  return css
    .replace(REMOTE_CSS_IMPORT, "")
    .replace(REMOTE_CSS_URL, "none")
    .replace(CSS_IMAGE_SET, (imageSet) =>
      REMOTE_CSS_STRING.test(imageSet) ? "none" : imageSet,
    );
}

// Whitespace and control characters inside a URL still let it run.
function normalizedUrl(value: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: browsers ignore these inside URL schemes
  return value.replace(/[\u0000- ]+/g, "");
}

function isRemoteSrcset(value: string): boolean {
  return value
    .split(",")
    .some((candidate) => REMOTE_URL.test(candidate.trim().split(/\s+/)[0]));
}

function cleanElement(element: Element): void {
  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name.toLowerCase();
    if (name.startsWith("on") || name === "srcdoc") {
      element.removeAttribute(attribute.name);
      continue;
    }
    if (name === "style") {
      element.setAttribute(attribute.name, sanitizeBookCss(attribute.value));
      continue;
    }
    const resource = RESOURCE_ATTRIBUTES.includes(name);
    if (!resource && !LINK_ATTRIBUTES.includes(name)) continue;
    const value = normalizedUrl(attribute.value);
    const remote =
      name === "srcset" ? isRemoteSrcset(value) : REMOTE_URL.test(value);
    if (
      SCRIPT_URL.test(value) ||
      (resource && remote) ||
      // Remote stylesheets and SVG references load like resources.
      ((name === "href" || name === "xlink:href") &&
        element.localName !== "a" &&
        remote)
    ) {
      element.removeAttribute(attribute.name);
    }
  }
}

/**
 * Removes scripts, script triggers, embedded documents, and remote requests
 * from a book's (X)HTML or SVG. Links to websites stay: the reader opens
 * them in a new tab.
 *
 * @example sanitizeBookMarkup(xhtml, "application/xhtml+xml");
 */
export function sanitizeBookMarkup(markup: string, mediaType: string): string {
  const parser = new DOMParser();
  let type = mediaType as DOMParserSupportedType;
  let doc = parser.parseFromString(markup, type);
  if (type !== "text/html" && doc.querySelector("parsererror")) {
    type = "text/html";
    doc = parser.parseFromString(markup, type);
  }

  for (const element of Array.from(doc.querySelectorAll(REMOVED_ELEMENTS))) {
    element.remove();
  }
  for (const animation of Array.from(doc.querySelectorAll(LINK_ANIMATIONS))) {
    if (/href$/i.test(animation.getAttribute("attributeName") ?? "")) {
      animation.remove();
    }
  }
  // Stylesheet links stay; prefetch, preconnect, and imports would fetch.
  for (const link of Array.from(doc.querySelectorAll("link"))) {
    if (!/\bstylesheet\b/i.test(link.getAttribute("rel") ?? "")) link.remove();
  }
  for (const style of Array.from(doc.querySelectorAll("style"))) {
    style.textContent = sanitizeBookCss(style.textContent ?? "");
  }
  for (const element of Array.from(doc.querySelectorAll("*"))) {
    cleanElement(element);
  }

  return type === "text/html"
    ? `<!DOCTYPE html>${doc.documentElement.outerHTML}`
    : new XMLSerializer().serializeToString(doc);
}
