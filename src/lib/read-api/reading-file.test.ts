import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchReadingFile,
  forgetReadingFiles,
} from "@/lib/read-api/reading-file";
import { FakeCacheStorage } from "@/test/fake-cache-storage";

const BOOK_URL = "/api/attachments/blob?pathname=book.epub";

/** The attachment route: sends the file unless the caller has this version. */
class FakeFileServer {
  file: { body: string; etag: string } | null = {
    body: "first edition",
    etag: '"1"',
  };
  signedIn = true;
  requests = 0;
  downloads = 0;
  /** Downloads the browser may also hold in its own HTTP cache. */
  httpCacheable = 0;

  fetch = async (_url: string, init: RequestInit = {}): Promise<Response> => {
    init.signal?.throwIfAborted();
    this.requests += 1;
    if (!this.signedIn) return new Response(null, { status: 401 });
    if (!this.file) return new Response(null, { status: 404 });
    const { body, etag } = this.file;
    if (new Headers(init.headers).get("if-none-match") === etag)
      return new Response(null, { status: 304, headers: { etag } });
    this.downloads += 1;
    if (init.cache !== "no-store") this.httpCacheable += 1;
    return new Response(body, { headers: { etag } });
  };
}

describe("reading files kept in the browser", () => {
  let server: FakeFileServer;
  let storage: FakeCacheStorage;

  beforeEach(() => {
    server = new FakeFileServer();
    storage = new FakeCacheStorage();
    vi.stubGlobal("fetch", server.fetch);
    vi.stubGlobal("caches", storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Opens a book as the readers do, until its copy is kept.
  async function open(attempt = 0) {
    const text = await (await fetchReadingFile(BOOK_URL, attempt)).text();
    await vi.waitFor(() => expect(storage.fileCount).toBe(1));
    return text;
  }

  it("downloads a file once and checks with the server on every open", async () => {
    expect(await open()).toBe("first edition");
    expect(await open()).toBe("first edition");
    expect(await open()).toBe("first edition");

    expect(server.downloads).toBe(1);
    expect(server.requests).toBe(3);
    // One copy: the browser doesn't hold the same book a second time.
    expect(server.httpCacheable).toBe(0);
  });

  it("downloads a file again once it changed or the reader retries", async () => {
    await open();
    server.file = { body: "second edition", etag: '"2"' };
    expect(await open()).toBe("second edition");
    expect(await open()).toBe("second edition");
    expect(server.downloads).toBe(2);

    await open(1);
    expect(server.downloads).toBe(3);
  });

  it("downloads a file whose kept copy the browser can't read", async () => {
    await open();
    storage.damaged = true;
    expect(await open()).toBe("first edition");
    expect(server.downloads).toBe(2);
  });

  it("doesn't open a kept copy the server no longer allows", async () => {
    await open();
    server.signedIn = false;
    await expect(fetchReadingFile(BOOK_URL)).rejects.toThrow();

    server.signedIn = true;
    server.file = null;
    await expect(fetchReadingFile(BOOK_URL)).rejects.toThrow();
    expect(storage.fileCount).toBe(0);
  });

  it("downloads nothing when the reader closes before it starts", async () => {
    const closed = new AbortController();
    const opening = fetchReadingFile(BOOK_URL, 0, closed.signal);
    closed.abort();

    await expect(opening).rejects.toThrow();
    expect(server.requests).toBe(0);
  });

  it("leaves files to the HTTP cache when the browser refuses to keep them", async () => {
    vi.stubGlobal("caches", undefined);

    const response = await fetchReadingFile(BOOK_URL);

    expect(await response.text()).toBe("first edition");
    expect(server.httpCacheable).toBe(1);
    await expect(forgetReadingFiles()).resolves.toBeUndefined();
  });
});
