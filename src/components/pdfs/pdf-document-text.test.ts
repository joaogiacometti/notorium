import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The slice of pdfjs-dist that extractPdfText uses: one loading task per
 * getDocument call, serving pages of text items, recording which pages were
 * read and whether the task was destroyed.
 */
class FakePdfjs {
  GlobalWorkerOptions = { workerSrc: "" };
  pages: string[] = [];
  failure: Error | null = null;
  requestedUrls: string[] = [];
  readPages: number[] = [];
  destroyedTasks = 0;

  getDocument = ({ url }: { url: string }) => {
    this.requestedUrls.push(url);
    const document = {
      numPages: this.pages.length,
      getPage: async (pageNumber: number) => {
        this.readPages.push(pageNumber);
        const text = this.pages[pageNumber - 1] ?? "";
        return {
          getTextContent: async () => ({
            items: text ? [{ str: text, hasEOL: false }] : [],
          }),
        };
      },
    };
    return {
      promise: this.failure
        ? Promise.reject(this.failure)
        : Promise.resolve(document),
      destroy: async () => {
        this.destroyedTasks++;
      },
    };
  };
}

const pdfjs = vi.hoisted(() => ({ current: null as FakePdfjs | null }));

vi.mock("pdfjs-dist", () => ({
  get GlobalWorkerOptions() {
    return pdfjs.current?.GlobalWorkerOptions;
  },
  getDocument: (options: { url: string }) =>
    pdfjs.current?.getDocument(options),
}));

async function extract(
  maxChars = 1_000,
  range?: { from?: number; to?: number },
) {
  const { extractPdfText } = await import(
    "@/components/pdfs/pdf-document-text"
  );
  return extractPdfText("/api/files/blob?id=pdf-1", maxChars, range);
}

describe("extractPdfText", () => {
  let fake: FakePdfjs;

  beforeEach(() => {
    fake = new FakePdfjs();
    pdfjs.current = fake;
  });

  it("joins the pages' text with blank lines and skips pages without text", async () => {
    fake.pages = ["Cell membranes", "", "control transport."];

    const text = await extract();

    expect(text).toBe("Cell membranes\n\ncontrol transport.");
    expect(fake.requestedUrls).toEqual(["/api/files/blob?id=pdf-1"]);
    expect(fake.GlobalWorkerOptions.workerSrc).not.toBe("");
  });

  it("is empty for a PDF without a text layer", async () => {
    fake.pages = ["", ""];

    expect(await extract()).toBe("");
  });

  it("stops reading pages once past the limit", async () => {
    fake.pages = ["a".repeat(10), "b".repeat(10), "c".repeat(10)];

    const text = await extract(15);

    expect(text).toBe(`${"a".repeat(10)}\n\n${"b".repeat(10)}`);
    expect(fake.readPages).toEqual([1, 2]);
  });

  it("destroys the loading task after reading", async () => {
    fake.pages = ["Cell membranes"];

    await extract();

    expect(fake.destroyedTasks).toBe(1);
  });

  it("reads only the requested inclusive page range", async () => {
    fake.pages = ["Cover", "Chapter 1", "Chapter 2", "Appendix"];

    const text = await extract(1_000, { from: 2, to: 3 });

    expect(text).toBe("Chapter 1\n\nChapter 2");
    expect(fake.readPages).toEqual([2, 3]);
  });

  it("destroys the loading task when the PDF fails to load", async () => {
    fake.failure = new Error("Invalid PDF structure");

    await expect(extract()).rejects.toThrow("Invalid PDF structure");
    expect(fake.destroyedTasks).toBe(1);
  });
});
