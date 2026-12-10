import { describe, expect, it } from "vitest";
import {
  parseLastDocument,
  serializeLastDocument,
} from "@/lib/navigation/last-document";

describe("last document cookie", () => {
  it("round-trips a note and a file", () => {
    for (const document of [
      { kind: "note", id: "n1" },
      { kind: "file", id: "f1" },
    ] as const) {
      expect(parseLastDocument(serializeLastDocument(document))).toEqual(
        document,
      );
    }
  });

  it.each([undefined, "", "note", "note:", ":n1", "folder:x1"])(
    "ignores the malformed value %j",
    (value) => {
      expect(parseLastDocument(value)).toBeNull();
    },
  );
});
