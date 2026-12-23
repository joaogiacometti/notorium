import { describe, expect, it } from "vitest";
import {
  filterSearchCommands,
  searchCommands,
} from "@/components/navbar/search-commands";
import { validThemes } from "@/lib/theme";

describe("searchCommands", () => {
  it("has unique ids", () => {
    const ids = searchCommands.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every command keywords", () => {
    for (const command of searchCommands) {
      expect(command.keywords.length).toBeGreaterThan(0);
    }
  });

  it("covers each create, navigate, theme, settings, and shortcuts action", () => {
    const kinds = new Set(searchCommands.map((command) => command.action.kind));
    expect(kinds).toContain("create");
    expect(kinds).toContain("navigate");
    expect(kinds).toContain("theme");
    expect(kinds).toContain("open-settings");
    expect(kinds).toContain("shortcuts-help");
  });

  it("exposes every valid theme", () => {
    const commandThemes = searchCommands.flatMap((command) =>
      command.action.kind === "theme" ? [command.action.theme] : [],
    );
    expect(new Set(commandThemes)).toEqual(new Set(validThemes));
  });
});

function labelsFor(query: string) {
  return filterSearchCommands(query).map((command) => command.label);
}

describe("filterSearchCommands", () => {
  it("returns every command for a blank query", () => {
    expect(filterSearchCommands("  ")).toEqual(searchCommands);
  });

  it("matches labels and keywords ignoring case", () => {
    expect(filterSearchCommands("THEME")).toHaveLength(4);
    expect(filterSearchCommands("halloween").map((c) => c.id)).toEqual([
      "theme-halloween",
    ]);
    expect(filterSearchCommands("Preferences").map((c) => c.id)).toEqual([
      "open-settings",
    ]);
  });

  it.each([
    ["home", ["Go to Home"]],
    ["review", ["Go to Review"]],
    ["start review", ["Go to Review"]],
    ["study", ["Go to Review"]],
    ["flashcards", ["Go to Flashcards"]],
    ["new note", ["Create note"]],
    ["new card", ["Create flashcard"]],
  ])("finds the commands for %j", (query, labels) => {
    expect(labelsFor(query)).toEqual(labels);
  });

  it("matches words in any order, ignoring accents", () => {
    expect(labelsFor("note new")).toEqual(["Create note"]);
    expect(labelsFor("réview")).toEqual(["Go to Review"]);
  });

  it("matches from the start of a word, not its middle", () => {
    expect(labelsFor("rev")).toEqual(["Go to Review"]);
    expect(labelsFor("art")).toEqual([]);
  });

  it.each(["new zzzz", "c++"])("finds nothing for %j", (query) => {
    expect(labelsFor(query)).toEqual([]);
  });
});
