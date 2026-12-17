import { beforeEach, describe, expect, it, vi } from "vitest";

const getOptionalSessionMock = vi.fn();
const getMediaStorageProviderMock = vi.fn();
const readBlobMock = vi.fn();

vi.mock("@/lib/auth/auth", () => ({
  getOptionalSession: getOptionalSessionMock,
}));

vi.mock("@/lib/media-storage/provider", () => ({
  getMediaStorageProvider: getMediaStorageProviderMock,
}));

function getRouteRequest(pathname: string, headers?: HeadersInit) {
  return new Request(
    `http://localhost/api/attachments/blob?pathname=${encodeURIComponent(pathname)}`,
    { headers },
  );
}

describe("GET /api/attachments/blob", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();

    getOptionalSessionMock.mockResolvedValue({
      user: {
        id: "user-1",
      },
    });

    readBlobMock.mockResolvedValue({
      stream: new Response("ok").body,
      contentType: "image/png",
      contentDisposition: "inline",
      etag: "etag-1",
      size: 2,
    });

    getMediaStorageProviderMock.mockResolvedValue({
      uploadImage: vi.fn(),
      readBlob: readBlobMock,
    });
  });

  it("returns 401 when there is no authenticated session", async () => {
    getOptionalSessionMock.mockResolvedValueOnce(null);

    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/notes/user-1/file.png"),
    );

    expect(response.status).toBe(401);
    expect(getMediaStorageProviderMock).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid pathname", async () => {
    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(getRouteRequest("../../etc/passwd"));

    expect(response.status).toBe(400);
    expect(getMediaStorageProviderMock).not.toHaveBeenCalled();
  });

  it("returns 403 when pathname owner does not match authenticated user", async () => {
    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/notes/user-2/file.png"),
    );

    expect(response.status).toBe(403);
    expect(getMediaStorageProviderMock).not.toHaveBeenCalled();
  });

  it("rejects a cached copy when the blob was deleted", async () => {
    readBlobMock.mockResolvedValueOnce(null);

    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/flashcards/user-1/file.png", {
        "if-none-match": "etag-1",
      }),
    );

    expect(response.status).toBe(404);
  });

  it("streams the current blob when the cached tag is stale", async () => {
    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/notes/user-1/file.png", {
        "if-none-match": "old",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("ok");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(response.headers.get("etag")).toBe("etag-1");
    expect(response.headers.get("content-length")).toBe("2");
  });

  it("reuses a cached copy only when storage confirms its tag", async () => {
    readBlobMock.mockResolvedValueOnce({ stream: null, etag: "etag-1" });
    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/notes/user-1/file.png", {
        "if-none-match": "etag-1",
      }),
    );

    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe("etag-1");
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(readBlobMock).toHaveBeenCalledWith(
      "notorium/notes/user-1/file.png",
      "etag-1",
    );
  });

  it("checks the session and owner before confirming a cached copy", async () => {
    const { GET } = await import("@/app/api/attachments/blob/route");
    const otherOwner = await GET(
      getRouteRequest("notorium/notes/user-2/file.png", {
        "if-none-match": "etag-1",
      }),
    );
    getOptionalSessionMock.mockResolvedValueOnce(null);
    const signedOut = await GET(
      getRouteRequest("notorium/notes/user-1/file.png", {
        "if-none-match": "etag-1",
      }),
    );

    expect(otherOwner.status).toBe(403);
    expect(signedOut.status).toBe(401);
  });

  it("reports a storage failure", async () => {
    readBlobMock.mockRejectedValueOnce(new Error("Unavailable"));
    const { GET } = await import("@/app/api/attachments/blob/route");
    const response = await GET(
      getRouteRequest("notorium/notes/user-1/file.png"),
    );
    expect(response.status).toBe(502);
  });
});
