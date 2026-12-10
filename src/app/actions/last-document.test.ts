import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieSetMock } = vi.hoisted(() => ({
  cookieSetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSetMock }),
}));

describe("rememberLastDocument", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects an unknown document kind without writing the cookie", async () => {
    const { rememberLastDocument } = await import(
      "@/app/actions/last-document"
    );

    await expect(
      rememberLastDocument({ kind: "folder", id: "x" } as never),
    ).rejects.toThrow();
    expect(cookieSetMock).not.toHaveBeenCalled();
  });

  it("persists the document kind and id", async () => {
    const { rememberLastDocument } = await import(
      "@/app/actions/last-document"
    );

    await rememberLastDocument({ kind: "file", id: "f1" });

    expect(cookieSetMock).toHaveBeenCalledWith(
      "notorium:last-document",
      "file:f1",
      expect.objectContaining({ path: "/" }),
    );
  });
});
