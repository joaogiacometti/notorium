import { describe, expect, it } from "vitest";
import {
  CODE_LANGUAGES,
  codeLanguageId,
  codeLanguageLabel,
  searchCodeLanguages,
} from "@/lib/editor/code-languages";
import { tiptapLowlight } from "@/lib/editor/tiptap-lowlight";

describe("code languages", () => {
  it("offers every language the editor highlights, and only those", () => {
    const ids = CODE_LANGUAGES.map(({ id }) => id);

    expect(ids).toEqual(expect.arrayContaining(tiptapLowlight.listLanguages()));
    expect(ids.filter((id) => !tiptapLowlight.registered(id))).toEqual([]);
  });

  it("lists plain text first, then the rest by name", () => {
    const [first, ...rest] = CODE_LANGUAGES.map(({ label }) => label);

    expect(first).toBe("Plain text");
    expect(rest).toEqual(rest.toSorted((a, b) => a.localeCompare(b, "en")));
  });

  it("gives each name to one language", () => {
    const names = CODE_LANGUAGES.flatMap(({ id, aliases }) => [id, ...aliases]);

    expect(new Set(names).size).toBe(names.length);
  });

  it.each([
    ["js", "javascript"],
    ["C#", "csharp"],
    ["c++", "cpp"],
    ["typescriptreact", "typescript"],
    ["html", "html"],
    ["toml", "toml"],
    ["python title=example.py", "python"],
    ["Haskell", "haskell"],
    ["", "plaintext"],
    [null, "plaintext"],
  ])("saves %s as %s", (name, id) => {
    expect(codeLanguageId(name)).toBe(id);
  });

  it("shows names outside the list as they were saved", () => {
    expect(codeLanguageLabel("csharp")).toBe("C#");
    expect(codeLanguageLabel("haskell")).toBe("haskell");
    expect(codeLanguageLabel("js")).toBe("js");
  });

  it.each([
    ["c", "C"],
    ["js", "JavaScript"],
    ["c#", "C#"],
    ["html", "HTML"],
    ["plain", "Plain text"],
  ])("finds %s first as %s", (query, label) => {
    expect(searchCodeLanguages(query)[0]?.label).toBe(label);
  });

  it("finds nothing for a language it doesn't know", () => {
    expect(searchCodeLanguages("haskell")).toEqual([]);
  });
});
