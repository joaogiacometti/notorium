import { parseOwnedAttachmentPathname } from "@/features/attachments/pathname";
import { getOptionalSession } from "@/lib/auth/auth";
import {
  isByteRangeUnsatisfiable,
  parseByteRangeHeader,
} from "@/lib/media-storage/byte-range";
import {
  getMediaStorageProvider,
  type MediaStorageProvider,
  type ReadBlobResult,
} from "@/lib/media-storage/provider";

// `no-cache` lets the browser keep the blob but ask before each reuse, so a
// signed-out browser or another account can't reopen it from its cache.
const BLOB_CACHE_CONTROL = "private, no-cache";

export async function GET(request: Request): Promise<Response> {
  const session = await getOptionalSession();
  if (!session) {
    return new Response(null, { status: 401 });
  }

  const url = new URL(request.url);
  const pathname = url.searchParams.get("pathname") ?? "";
  const parsedPath = parseOwnedAttachmentPathname(pathname);

  if (!parsedPath) {
    return new Response(null, { status: 400 });
  }

  if (parsedPath.ownerId !== session.user.id) {
    return new Response(null, { status: 403 });
  }

  // A stored pathname is unique and never overwritten, so a copy the browser
  // already holds is still current. Confirming it without reading storage
  // keeps repeat opens off the storage bill, which counts every read as data
  // transfer, while the session and owner checks above still run every time.
  const cachedEtag = request.headers.get("if-none-match");
  if (cachedEtag) {
    return new Response(null, {
      status: 304,
      headers: { etag: cachedEtag, "cache-control": BLOB_CACHE_CONTROL },
    });
  }

  const provider = await getMediaStorageProvider();

  const range = parseByteRangeHeader(request.headers.get("range")) ?? undefined;
  try {
    const blob = await provider.readBlob({
      pathname: parsedPath.pathname,
      range,
    });

    if (!blob) {
      return new Response(null, { status: 404 });
    }

    return new Response(blob.stream, {
      status: blob.contentRange ? 206 : 200,
      headers: buildBlobResponseHeaders(blob),
    });
  } catch {
    return buildFailedReadResponse(provider, parsedPath.pathname, range);
  }
}

// Storage rejects a range past the end of the file as an error, not a status
// the SDK returns, so only this failure path pays for the extra size lookup.
async function buildFailedReadResponse(
  provider: MediaStorageProvider,
  pathname: string,
  range: string | undefined,
): Promise<Response> {
  const stored = range
    ? await provider.headBlob(pathname).catch(() => null)
    : null;
  if (!range || !stored || !isByteRangeUnsatisfiable(range, stored.size)) {
    return new Response(null, { status: 502 });
  }

  return new Response(null, {
    status: 416,
    headers: { "content-range": `bytes */${stored.size}` },
  });
}

// `accept-ranges` lets pdf.js switch to partial reads, so a large PDF loads
// only the pages being viewed instead of the whole file.
function buildBlobResponseHeaders(blob: ReadBlobResult): Headers {
  const headers = new Headers();
  headers.set("content-type", blob.contentType);
  headers.set("content-disposition", blob.contentDisposition);
  headers.set("cache-control", BLOB_CACHE_CONTROL);
  headers.set("etag", blob.etag);
  headers.set("content-length", String(blob.size));
  headers.set("accept-ranges", "bytes");
  if (blob.contentRange) {
    headers.set("content-range", blob.contentRange);
  }
  return headers;
}
