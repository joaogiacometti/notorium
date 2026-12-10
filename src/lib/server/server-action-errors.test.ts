import { describe, expect, it } from "vitest";
import {
  actionError,
  type ErrorCode,
  getActionErrorMessage,
  resolveActionErrorMessage,
  toActionErrorResult,
} from "@/lib/server/server-action-errors";

describe("getActionErrorMessage", () => {
  it("returns the error message for a known key", () => {
    expect(getActionErrorMessage("auth.loginFailed")).toBe("Login failed.");
  });

  it("returns the flashcard folder limit message", () => {
    expect(getActionErrorMessage("limits.flashcardLimit", { max: 3 })).toBe(
      "System limit reached: you can have up to 3 flashcards per folder.",
    );
  });

  // Codes typed as ErrorCode can still be unknown at runtime, such as one a
  // newer deploy added that this bundle has no message for.
  it("returns the generic message for a code it has no message for", () => {
    expect(getActionErrorMessage("unknown.key" as ErrorCode)).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("resolveActionErrorMessage", () => {
  it("returns the error message for an action error result", () => {
    const result = resolveActionErrorMessage(actionError("auth.loginFailed"));

    expect(result).toBe("Login failed.");
  });
});

describe("toActionErrorResult", () => {
  it("keeps a body that carries an error code", () => {
    const body = { success: false, errorCode: "auth.forbidden" };

    expect(toActionErrorResult(body)).toBe(body);
  });

  it("falls back to the generic error for other bodies", () => {
    expect(toActionErrorResult("<html>")).toMatchObject({
      errorCode: "common.generic",
    });
    expect(toActionErrorResult({ errorCode: 42 })).toMatchObject({
      errorCode: "common.generic",
    });
  });

  it("falls back to the generic error for a code it has no message for", () => {
    expect(toActionErrorResult({ errorCode: "unknown.key" })).toMatchObject({
      errorCode: "common.generic",
    });
  });
});
