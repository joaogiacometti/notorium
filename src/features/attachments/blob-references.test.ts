import { beforeEach, describe, expect, it, vi } from "vitest";
import { testDocument } from "@/test/document";
import { testOcclusion } from "@/test/occlusion";

const fromMock = vi.fn();
const selectMock = vi.fn(() => ({ from: fromMock }));

vi.mock("@/db/index", () => ({
  getDb: () => ({ select: selectMock }),
}));

const fileTable = vi.hoisted(() => ({
  blobPathname: "file.blob_pathname",
}));

vi.mock("@/db/schema", () => ({
  note: "note_table",
  flashcard: "flashcard_table",
  file: fileTable,
}));

const upload = (name: string) => `/api/attachments/blob?pathname=${name}`;
const withImage = (name: string) =>
  testDocument(`<p>text</p><img src="${upload(name)}">`);

describe("collectAllReferencedPathnames", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockImplementation((table: unknown) => {
      if (table === fileTable) {
        return Promise.resolve([{ blobPathname: "notorium/files/u/book.pdf" }]);
      }
      switch (table) {
        case "note_table":
          return Promise.resolve([{ content: withImage("note-a") }]);
        case "flashcard_table":
          return Promise.resolve([
            {
              front: withImage("front-a"),
              back: withImage("back-a"),
              occlusion: null,
            },
            {
              front: testDocument(""),
              back: testDocument(""),
              occlusion: {
                ...testOcclusion([]),
                image: { src: upload("picture-a"), width: 800, height: 600 },
              },
            },
          ]);
        default:
          return Promise.resolve([]);
      }
    });
  });

  it("unions referenced pathnames across every media-bearing table", async () => {
    const { collectAllReferencedPathnames } = await import(
      "@/features/attachments/blob-references"
    );

    const referenced = await collectAllReferencedPathnames();

    expect(referenced).toEqual(
      new Set([
        "note-a",
        "front-a",
        "back-a",
        "picture-a",
        "notorium/files/u/book.pdf",
      ]),
    );
  });
});
