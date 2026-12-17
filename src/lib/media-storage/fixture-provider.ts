import "server-only";

import {
  deleteFixtureBlobs,
  headFixtureBlob,
  listFixtureBlobs,
  streamFixtureBlob,
  writeFixtureBlob,
} from "@/lib/media-storage/fixture-blob-store";
import type { MediaStorageProvider } from "@/lib/media-storage/provider";
import { buildMediaStoragePathname } from "@/lib/media-storage/storage-pathname";

// The Vercel Blob SDK reads the store id from a client token's fourth `_`
// segment, so this prefix lets its browser `put` run against a routed fake.
const FIXTURE_CLIENT_TOKEN_PREFIX = "vercel_blob_client_fixture_";

/**
 * Media storage backed by a local folder, for Playwright runs only. Browser
 * uploads still go through the Vercel Blob client, which e2e tests intercept
 * and write into the same folder.
 *
 * @example
 * const provider = createFixtureMediaStorageProvider("test-results/media-storage-fixture");
 */
export function createFixtureMediaStorageProvider(
  rootDir: string,
): MediaStorageProvider {
  return {
    async uploadImage(input) {
      const pathname = buildMediaStoragePathname({
        userId: input.userId,
        context: input.context,
        fileName: input.fileName,
        fallbackFileName: "pasted-image",
      });
      await writeFixtureBlob(rootDir, pathname, input.bytes, input.mimeType);
      return { url: `fixture://${pathname}`, pathname };
    },
    async readBlob(pathname, ifNoneMatch) {
      const head = await headFixtureBlob(rootDir, pathname);
      if (!head) return null;
      const etag = `"${head.size}-${head.uploadedAt.getTime()}"`;
      if (ifNoneMatch === etag) return { stream: null, etag };
      return {
        stream: streamFixtureBlob(rootDir, pathname),
        contentType: head.contentType,
        contentDisposition: "inline",
        etag,
        size: head.size,
      };
    },
    headBlob: (pathname) => headFixtureBlob(rootDir, pathname),
    async createClientUploadToken(input) {
      return `${FIXTURE_CLIENT_TOKEN_PREFIX}${Buffer.from(input.pathname).toString("base64url")}`;
    },
    deleteImages: (input) => deleteFixtureBlobs(rootDir, input.pathnames),
    async listImagePathnames(input) {
      const entries = await listFixtureBlobs(rootDir, input.prefix);
      return entries.map((entry) => entry.pathname);
    },
    listImageEntries: (input) => listFixtureBlobs(rootDir, input.prefix),
  };
}
