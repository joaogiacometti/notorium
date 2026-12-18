import { describe, expect, it } from "vitest";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";

describe("readAssistantErrorMessage", () => {
  it("resolves the route's error code to its message", () => {
    const error = new Error(
      JSON.stringify({ success: false, errorCode: "assistant.unavailable" }),
    );

    expect(readAssistantErrorMessage(error)).toBe(
      "The assistant is temporarily unavailable.",
    );
  });

  it("falls back to the generic message for network errors", () => {
    expect(readAssistantErrorMessage(new Error("Failed to fetch"))).toBe(
      "Something went wrong. Please try again.",
    );
  });
});
