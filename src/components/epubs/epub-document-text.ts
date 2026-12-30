"use client";

import { assertNoDrm, openEpubArchive } from "@/components/epubs/epub-archive";

const CONTAINER_PATH = "META-INF/container.xml";
const BLOCK_SELECTOR =
  "p, div, li, h1, h2, h3, h4, h5, h6, blockquote, pre, tr, section, article";

/**
 * Extracts plain text from an EPUB in spine order in the browser, stopping
 * once past `maxChars` or when `signal` aborts. Uses DOMParser (which never
 * executes book scripts) and refuses DRM-protected books.
 *
 * @example const text = await extractEpubText(url, 200_000, signal);
 */
export async function extractEpubText(
  url: string,
  maxChars: number,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`EPUB fetch failed (${response.status})`);
  }
  const archive = await openEpubArchive(await response.blob());
  await assertNoDrm(archive);

  const container = parseXml(await archive.loadText(CONTAINER_PATH));
  const packagePath = container
    ?.getElementsByTagName("rootfile")[0]
    ?.getAttribute("full-path");
  if (!packagePath) return "";

  const opf = parseXml(await archive.loadText(packagePath));
  if (!opf) return "";

  const manifest = new Map<string, string>();
  for (const item of Array.from(opf.getElementsByTagName("item"))) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (id && href) manifest.set(id, resolveZipPath(packagePath, href));
  }

  const sections: string[] = [];
  let length = 0;
  for (const itemref of Array.from(opf.getElementsByTagName("itemref"))) {
    if (length > maxChars || signal?.aborted) break;
    const idref = itemref.getAttribute("idref");
    const path = idref ? manifest.get(idref) : undefined;
    if (!path) continue;
    const markup = await archive.loadText(path);
    if (!markup) continue;
    const text = extractHtmlText(markup);
    if (!text) continue;
    sections.push(text);
    length += text.length + 2;
  }
  return sections.join("\n\n");
}

function parseXml(text: string | null): Document | null {
  if (!text) return null;
  const doc = new DOMParser().parseFromString(text, "application/xml");
  return doc.querySelector("parsererror") ? null : doc;
}

function extractHtmlText(markup: string): string {
  const doc = new DOMParser().parseFromString(markup, "text/html");
  for (const element of Array.from(
    doc.querySelectorAll("script, style, noscript"),
  )) {
    element.remove();
  }
  // Prevent adjacent block tags (e.g. <h1>Title</h1><p>Body</p>) from jamming together.
  for (const block of Array.from(
    doc.body?.querySelectorAll(BLOCK_SELECTOR) ?? [],
  )) {
    block.append("\n");
  }
  return (doc.body?.textContent ?? "")
    .replaceAll(/[ \t\r]+/g, " ")
    .replaceAll(/ *\n */g, "\n")
    .replaceAll(/\n{3,}/g, "\n\n")
    .trim();
}

function resolveZipPath(basePath: string, relativeHref: string): string {
  const cleanHref = relativeHref.split("#")[0]?.split("?")[0] ?? "";
  let decoded = cleanHref;
  try {
    decoded = decodeURIComponent(cleanHref);
  } catch {
    // Keep literal href when an EPUB contains an unescaped `%`.
  }
  const baseDir = basePath.includes("/")
    ? basePath.slice(0, basePath.lastIndexOf("/") + 1)
    : "";
  const resolved: string[] = [];
  for (const part of `${baseDir}${decoded}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return resolved.join("/");
}
