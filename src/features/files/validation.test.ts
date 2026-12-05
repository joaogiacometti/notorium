import { describe, expect, it } from "vitest";
import {
  createFileSchema,
  prepareFileUploadSchema,
  renameFileSchema,
  saveFileReadingLocationSchema,
  saveFileReadingPageSchema,
} from "@/features/files/validation";
import { LIMITS } from "@/lib/config/limits";

describe("prepareFileUploadSchema", () => {
  it("accepts a folder, file name, and positive size", () => {
    const result = prepareFileUploadSchema.safeParse({
      folderId: "s1",
      fileName: "book.pdf",
      sizeBytes: 1024,
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty file", () => {
    const result = prepareFileUploadSchema.safeParse({
      folderId: "s1",
      fileName: "book.pdf",
      sizeBytes: 0,
    });

    expect(result.success).toBe(false);
  });
});

describe("createFileSchema", () => {
  it("trims the title", () => {
    const result = createFileSchema.parse({
      folderId: "s1",
      title: "  Calculus  ",
      fileName: "calc.pdf",
      blobPathname: "notorium/files/u/id-calc.pdf",
    });

    expect(result.title).toBe("Calculus");
  });

  it("rejects a blank title", () => {
    const result = createFileSchema.safeParse({
      folderId: "s1",
      title: "   ",
      fileName: "calc.pdf",
      blobPathname: "notorium/files/u/id-calc.pdf",
    });

    expect(result.success).toBe(false);
  });
});

describe("renameFileSchema", () => {
  it("rejects a title over the limit", () => {
    const result = renameFileSchema.safeParse({
      id: "p1",
      title: "a".repeat(LIMITS.fileTitleMax + 1),
    });

    expect(result.success).toBe(false);
  });
});

describe("saveFileReadingPageSchema", () => {
  it("accepts a page within the document", () => {
    const result = saveFileReadingPageSchema.safeParse({
      id: "p1",
      page: 3,
      pageCount: 10,
    });

    expect(result.success).toBe(true);
  });

  it.each([0, 1.5, -2])("rejects page %s", (page) => {
    const result = saveFileReadingPageSchema.safeParse({
      id: "p1",
      page,
      pageCount: 10,
    });

    expect(result.success).toBe(false);
  });
});

describe("saveFileReadingLocationSchema", () => {
  it("accepts a CFI with progress through the book", () => {
    const result = saveFileReadingLocationSchema.safeParse({
      id: "e1",
      location: "epubcfi(/6/4!/4/2/1:0)",
      progress: 0.4,
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ["a location that is not a CFI", "chapter-3.xhtml", 0.4],
    ["progress past the end", "epubcfi(/6/4!)", 1.2],
    ["negative progress", "epubcfi(/6/4!)", -0.1],
    [
      "an oversized location",
      `epubcfi(${"/4".repeat(LIMITS.fileLocationMax)})`,
      0.4,
    ],
  ])("rejects %s", (_label, location, progress) => {
    const result = saveFileReadingLocationSchema.safeParse({
      id: "e1",
      location,
      progress,
    });

    expect(result.success).toBe(false);
  });
});
