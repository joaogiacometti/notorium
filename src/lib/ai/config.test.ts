import { beforeEach, describe, expect, it, vi } from "vitest";

const serverEnv = vi.hoisted(() => ({
  current: {} as Record<string, string | undefined>,
}));

vi.mock("@/env", () => ({ getServerEnv: () => serverEnv.current }));

const openRouterEnv = {
  OPENROUTER_API_KEY: "sk-or-v1-test",
};

describe("resolveAiSettings", () => {
  beforeEach(() => {
    serverEnv.current = { ...openRouterEnv };
  });

  it("defaults to openai/gpt-6-luna and turns thinking off", async () => {
    const { resolveAiSettings } = await import("@/lib/ai/config");

    expect(resolveAiSettings()).toEqual({
      model: "openai/gpt-6-luna",
      apiKey: "sk-or-v1-test",
      reasoningEffort: "none",
    });
  });

  it("uses the configured model and reasoning effort overrides", async () => {
    serverEnv.current.OPENROUTER_MODEL = "anthropic/claude-haiku-5.5";
    serverEnv.current.OPENROUTER_REASONING_EFFORT = "low";
    const { resolveAiSettings } = await import("@/lib/ai/config");

    expect(resolveAiSettings()).toMatchObject({
      model: "anthropic/claude-haiku-5.5",
      reasoningEffort: "low",
    });
  });
});
