import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_DATABASE_URL = process.env.DATABASE_URL;

function restoreEnv() {
  if (ORIGINAL_DATABASE_URL === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = ORIGINAL_DATABASE_URL;
  }
}

describe("db init", () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    restoreEnv();
    vi.restoreAllMocks();
    vi.doUnmock("@/env");
  });

  it("does not build database client at import time", async () => {
    await expect(import("@/db/index")).resolves.toBeTruthy();
  });

  it("throws when DATABASE_URL is missing on first db access", async () => {
    const { getDb } = await import("@/db/index");

    expect(() => getDb()).toThrowError("Invalid environment variables:");
  });

  it("logs a dropped idle connection instead of crashing", async () => {
    vi.doMock("@/env", () => ({
      getServerEnv: () => ({ DATABASE_URL: "postgres://stub@localhost/stub" }),
    }));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { getDb } = await import("@/db/index");
    const pool = getDb().$client;

    const dropped = Object.assign(new Error("Connection terminated"), {
      code: "57P01",
    });
    expect(() => pool.emit("error", dropped)).not.toThrow();
    expect(consoleError).toHaveBeenCalledOnce();
    expect(JSON.parse(String(consoleError.mock.calls[0]?.[0]))).toMatchObject({
      event: "db_pool_client_failed",
    });
  });
});
