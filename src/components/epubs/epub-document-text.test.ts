// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EpubArchive } from "@/components/epubs/epub-archive";

const archiveState = vi.hoisted(() => ({
  files: new Map<string, string>(),
}));

vi.mock("@/components/epubs/epub-archive", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/epubs/epub-archive")>();
  return {
    ...actual,
    openEpubArchive: async (): Promise<EpubArchive> => ({
      has: (name) => archiveState.files.has(name),
      loadText: async (name) => archiveState.files.get(name) ?? null,
      loadBlob: async () => null,
      getSize: (name) => archiveState.files.get(name)?.length ?? 0,
    }),
  };
});

describe("extractEpubText", () => {
  beforeEach(() => {
    archiveState.files = new Map([
      [
        "META-INF/container.xml",
        `<container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
      ],
      [
        "OEBPS/content.opf",
        `<package><manifest><item id="c1" href="ch1%20raw%.xhtml"/><item id="c2" href="ch2.xhtml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
      ],
      [
        "OEBPS/ch1%20raw%.xhtml",
        `<html><body><h1>Limits</h1><script>evil()</script><p>A limit describes behavior near a point.</p></body></html>`,
      ],
      [
        "OEBPS/ch2.xhtml",
        `<html><body><p>Continuity requires the limit to equal the value.</p></body></html>`,
      ],
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["zip"]), { status: 200 })),
    );
  });

  it("extracts spine chapter text without scripts and respects maxChars", async () => {
    const { extractEpubText } = await import(
      "@/components/epubs/epub-document-text"
    );

    const full = await extractEpubText("/files/book.epub", 1_000);
    expect(full).toContain("Limits\nA limit describes behavior near a point.");
    expect(full).toContain("Continuity requires the limit to equal the value.");
    expect(full).not.toContain("evil()");

    const clipped = await extractEpubText("/files/book.epub", 20);
    expect(clipped).toContain("Limits");
    expect(clipped).not.toContain("Continuity");
  });

  it("refuses DRM-protected EPUBs", async () => {
    archiveState.files.set("META-INF/rights.xml", "<rights/>");
    const { extractEpubText } = await import(
      "@/components/epubs/epub-document-text"
    );

    await expect(extractEpubText("/files/drm.epub", 1_000)).rejects.toThrow(
      /DRM/i,
    );
  });
});
