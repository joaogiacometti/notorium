import { describe, expect, it } from "vitest";
import {
  filterSearchCommands,
  searchCommandGroupOrder,
  searchCommands,
} from "@/components/navbar/search-commands";
import { validThemes } from "@/lib/theme";

describe("searchCommands", () => {
  it("has unique ids", () => {
    const ids = searchCommands.map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every command keywords and a known group", () => {
    for (const command of searchCommands) {
      expect(command.keywords.length).toBeGreaterThan(0);
      expect(searchCommandGroupOrder).toContain(command.group);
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

  it("returns nothing when no command matches", () => {
    expect(filterSearchCommands("zzzz")).toEqual([]);
  });
});
