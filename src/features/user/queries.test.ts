import { beforeEach, describe, expect, it, vi } from "vitest";

const limitMock = vi.fn();
const selectWhereMock = vi.fn(() => ({
  limit: limitMock,
}));
const selectMock = vi.fn(() => ({
  from: () => ({
    where: selectWhereMock,
  }),
}));
const eqMock = vi.fn((column, value) => ({ column, value }));

vi.mock("@/db/index", () => ({
  getDb: () => ({
    select: selectMock,
  }),
}));

vi.mock("drizzle-orm", () => ({
  eq: eqMock,
}));

vi.mock("@/db/schema", () => ({
  user: {
    id: "user_id_column",
    preferredTheme: "user_preferred_theme_column",
    soundEffectsEnabled: "user_sound_effects_enabled_column",
  },
}));

describe("getUserPreferredTheme", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the stored theme when it is valid", async () => {
    limitMock.mockResolvedValueOnce([{ preferredTheme: "dark" }]);

    const { getUserPreferredTheme } = await import("@/features/user/queries");
    const result = await getUserPreferredTheme("user-1");

    expect(result).toBe("dark");
  });

  it("falls back to system when the stored theme is invalid", async () => {
    limitMock.mockResolvedValueOnce([{ preferredTheme: "midnight" }]);

    const { getUserPreferredTheme } = await import("@/features/user/queries");
    const result = await getUserPreferredTheme("user-1");

    expect(result).toBe("system");
  });

  it.each(["gruvbox", "catppuccin-mocha"])(
    "falls back to system for the retired %s theme",
    async (retiredTheme) => {
      limitMock.mockResolvedValueOnce([{ preferredTheme: retiredTheme }]);

      const { getUserPreferredTheme } = await import("@/features/user/queries");
      const result = await getUserPreferredTheme("user-1");

      expect(result).toBe("system");
    },
  );

  it("falls back to system when the user has no stored theme", async () => {
    limitMock.mockResolvedValueOnce([]);

    const { getUserPreferredTheme } = await import("@/features/user/queries");
    const result = await getUserPreferredTheme("user-1");

    expect(result).toBe("system");
  });
});

describe("getUserSoundEffectsEnabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns false when the user disabled sound effects", async () => {
    limitMock.mockResolvedValueOnce([{ soundEffectsEnabled: false }]);

    const { getUserSoundEffectsEnabled } = await import(
      "@/features/user/queries"
    );
    const result = await getUserSoundEffectsEnabled("user-1");

    expect(result).toBe(false);
  });

  it("defaults to true when no user row is found", async () => {
    limitMock.mockResolvedValueOnce([]);

    const { getUserSoundEffectsEnabled } = await import(
      "@/features/user/queries"
    );
    const result = await getUserSoundEffectsEnabled("user-1");

    expect(result).toBe(true);
  });
});
