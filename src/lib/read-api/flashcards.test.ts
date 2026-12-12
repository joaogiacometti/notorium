import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchFlashcardContents,
  fetchFlashcardsManagePage,
  fetchFlashcardVersions,
} from "@/lib/read-api/flashcards";
import { FakeReadApiFetch } from "@/test/fake-read-api-fetch";

describe("flashcard read-api fetchers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects a failed manage-page read instead of returning empty cards", async () => {
    new FakeReadApiFetch()
      .install()
      .replyJson(500, { errorCode: "common.generic" });

    await expect(
      fetchFlashcardsManagePage({ pageIndex: 0, pageSize: 25 }),
    ).rejects.toMatchObject({ status: 500, errorCode: "common.generic" });
  });

  it("loads copy contents in URL-sized chunks and in the requested order", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => `c${index}`);
    const toItem = (id: string) => ({
      id,
      front: id,
      back: "",
      folderPath: "",
    });
    const server = new FakeReadApiFetch()
      .install()
      .replyJson(200, ids.slice(0, 100).reverse().map(toItem))
      .replyJson(200, ids.slice(101).map(toItem));

    const contents = await fetchFlashcardContents(ids);

    expect(server.requestedUrls).toHaveLength(2);
    expect(
      new URL(server.requestedUrls[0], "https://app.test").searchParams.getAll(
        "ids",
      ),
    ).toEqual(ids.slice(0, 100));
    expect(
      new URL(server.requestedUrls[1], "https://app.test").searchParams.getAll(
        "ids",
      ),
    ).toEqual(ids.slice(100));
    expect(contents.map((item) => item.id)).toEqual(
      ids.filter((id) => id !== "c100"),
    );
  });

  it("checks card versions in URL-sized chunks, reviving their dates", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => `c${index}`);
    const updatedAt = new Date("2026-04-20T10:00:00.000Z");
    const server = new FakeReadApiFetch()
      .install()
      .replyJson(200, [
        { id: "c0", updatedAt: { $date: updatedAt.toISOString() } },
      ])
      .replyJson(200, [
        { id: "c149", updatedAt: { $date: updatedAt.toISOString() } },
      ]);

    const versions = await fetchFlashcardVersions(ids);

    expect(server.requestedUrls).toHaveLength(2);
    expect(versions).toEqual([
      { id: "c0", updatedAt },
      { id: "c149", updatedAt },
    ]);
  });

  it("rejects the copy load when any chunk fails", async () => {
    new FakeReadApiFetch()
      .install()
      .replyJson(500, { errorCode: "common.generic" });

    await expect(fetchFlashcardContents(["c1"])).rejects.toThrow("status 500");
  });
});
