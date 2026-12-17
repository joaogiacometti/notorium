import "server-only";

import { getServerEnv } from "@/env";
import { createFixtureMediaStorageProvider } from "@/lib/media-storage/fixture-provider";
import type { MediaStorageContext } from "@/lib/media-storage/storage-pathname";
import { createVercelBlobMediaStorageProvider } from "@/lib/media-storage/vercel-blob-provider";

/** Contexts that accept image uploads; files upload straight from the browser. */
export type MediaStorageUploadContext = Exclude<MediaStorageContext, "files">;

export interface UploadImageInput {
  userId: string;
  context: MediaStorageUploadContext;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface UploadImageResult {
  url: string;
  pathname: string;
}

export interface DeleteImagesInput {
  pathnames: string[];
}

export interface ListImagesInput {
  prefix: string;
}

export interface StoredBlobEntry {
  pathname: string;
  uploadedAt: Date;
}

export type ReadBlobResult =
  | { stream: null; etag: string }
  | {
      stream: ReadableStream<Uint8Array>;
      contentType: string;
      contentDisposition: string;
      etag: string;
      size: number;
    };

export interface StoredBlobHead {
  size: number;
  contentType: string;
}

export interface CreateClientUploadTokenInput {
  pathname: string;
  maximumSizeInBytes: number;
  allowedContentTypes: string[];
}

export interface MediaStorageProvider {
  uploadImage(input: UploadImageInput): Promise<UploadImageResult>;
  readBlob(
    pathname: string,
    ifNoneMatch?: string,
  ): Promise<ReadBlobResult | null>;
  headBlob(pathname: string): Promise<StoredBlobHead | null>;
  /** Issues a short-lived token that lets the browser upload one private blob. */
  createClientUploadToken(input: CreateClientUploadTokenInput): Promise<string>;
  deleteImages(input: DeleteImagesInput): Promise<void>;
  listImagePathnames(input: ListImagesInput): Promise<string[]>;
  listImageEntries(input: ListImagesInput): Promise<StoredBlobEntry[]>;
}

/**
 * Returns the fixture provider in Playwright runs, otherwise Vercel Blob.
 *
 * @example
 * const provider = await getMediaStorageProvider();
 */
export async function getMediaStorageProvider(): Promise<MediaStorageProvider> {
  const fixtureDir = getServerEnv().NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR;
  if (fixtureDir) {
    return createFixtureMediaStorageProvider(fixtureDir);
  }
  return createVercelBlobMediaStorageProvider();
}
