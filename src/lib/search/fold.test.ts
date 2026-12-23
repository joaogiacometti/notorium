import { describe, expect, it } from "vitest";
import { foldSearchText } from "@/lib/search/fold";

describe("foldSearchText", () => {
  it("lowercases and strips accents", () => {
    expect(foldSearchText("Função ÇÃO Ñandú")).toBe("funcao cao nandu");
  });

  it("keeps the original length so match indexes map back", () => {
    for (const value of ["Straße", "İstanbul", "éclair", "😀 émoji"]) {
      expect(foldSearchText(value)).toHaveLength(value.length);
    }
  });
});
