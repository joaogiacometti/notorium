import { describe, expect, it } from "vitest";
import {
  conceptMapContentSchema,
  conceptMapText,
} from "@/features/concept-maps/contract";
import { LIMITS } from "@/lib/config/limits";

function concept(id: string, text = id) {
  return { id, text, x: 0, y: 0 };
}

function link(id: string, from: string, to: string, label = "") {
  return { id, from, to, label };
}

function isValid(content: unknown) {
  return conceptMapContentSchema.safeParse(content).success;
}

describe("conceptMapContentSchema", () => {
  const concepts = [concept("a"), concept("b")];

  it("accepts an empty map and links in both directions", () => {
    expect(isValid({ concepts: [], links: [] })).toBe(true);
    expect(
      isValid({
        concepts,
        links: [link("1", "a", "b", "causes"), link("2", "b", "a")],
      }),
    ).toBe(true);
  });

  it.each([
    ["a link to a concept that is not on the map", [link("1", "a", "gone")]],
    ["a link from a concept to itself", [link("1", "a", "a")]],
    ["the same link twice", [link("1", "a", "b"), link("2", "a", "b")]],
    ["two links with one id", [link("1", "a", "b"), link("1", "b", "a")]],
  ])("rejects %s", (_case, links) => {
    expect(isValid({ concepts, links })).toBe(false);
  });

  it("rejects unnamed, repeated and too many concepts", () => {
    expect(isValid({ concepts: [concept("a", " ")], links: [] })).toBe(false);
    expect(isValid({ concepts: [concept("a"), concept("a")], links: [] })).toBe(
      false,
    );
    const many = Array.from({ length: LIMITS.conceptsPerMapMax + 1 }, (_, i) =>
      concept(`c${i}`),
    );
    expect(isValid({ concepts: many, links: [] })).toBe(false);
  });
});

describe("conceptMapText", () => {
  it("reads each link as a sentence, then the ideas nothing links to", () => {
    expect(
      conceptMapText({
        concepts: [
          concept("a", "Rain"),
          concept("b", "Floods"),
          concept("c", "Rivers"),
          concept("d", "Drought"),
        ],
        links: [link("1", "a", "b", "causes"), link("2", "a", "c")],
      }),
    ).toBe("Rain — causes → Floods\nRain → Rivers\nDrought");
  });
});
