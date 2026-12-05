import { describe, expect, it } from "vitest";
import { fileTitleFromFileName, getFileProblem } from "@/features/files/utils";
import { LIMITS } from "@/lib/config/limits";
import { resolveValidationMessages } from "@/lib/validations/validation-messages";

function fileProblemText(file: { name: string; type: string; size: number }) {
  return resolveValidationMessages(getFileProblem(file) ?? undefined);
}

describe("fileTitleFromFileName", () => {
  it("drops the extension", () => {
    expect(fileTitleFromFileName("Linear Algebra.PDF")).toBe("Linear Algebra");
  });

  it("keeps a dot that is not a supported extension", () => {
    expect(fileTitleFromFileName("Chapter 1.2")).toBe("Chapter 1.2");
  });

  it("drops an EPUB extension", () => {
    expect(fileTitleFromFileName("Origin of Species.epub")).toBe(
      "Origin of Species",
    );
  });

  it("clips long names to the title limit", () => {
    const title = fileTitleFromFileName(`${"a".repeat(300)}.pdf`);
    expect(title).toHaveLength(LIMITS.fileTitleMax);
  });
});

describe("getFileProblem", () => {
  it("accepts a PDF within the size limit", () => {
    expect(
      getFileProblem({ name: "a.pdf", type: "application/pdf", size: 10 }),
    ).toBeNull();
  });

  it("accepts a .pdf file whose browser type is empty", () => {
    expect(getFileProblem({ name: "a.pdf", type: "", size: 10 })).toBeNull();
  });

  it("accepts an EPUB by type or, when the type is missing or generic, by extension", () => {
    for (const type of [
      "application/epub+zip",
      "",
      "application/octet-stream",
    ]) {
      expect(getFileProblem({ name: "book.epub", type, size: 10 })).toBeNull();
    }
  });

  it("rejects other file types", () => {
    expect(
      fileProblemText({ name: "a.png", type: "image/png", size: 10 }),
    ).toBe("Choose a PDF or EPUB file.");
  });

  it("rejects an empty file", () => {
    expect(
      fileProblemText({ name: "a.pdf", type: "application/pdf", size: 0 }),
    ).toBe("This file is empty.");
  });

  it("rejects files over the size limit", () => {
    expect(
      fileProblemText({
        name: "a.pdf",
        type: "application/pdf",
        size: LIMITS.fileMaxBytes + 1,
      }),
    ).toBe("Files can be at most 100 MB.");
  });
});
