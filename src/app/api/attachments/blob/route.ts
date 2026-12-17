import { parseOwnedAttachmentPathname } from "@/features/attachments/pathname";
import { hasStoredFileForUser } from "@/features/files/queries";
import { getOptionalSession } from "@/lib/auth/auth";
import { getMediaStorageProvider } from "@/lib/media-storage/provider";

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

  try {
    if (
      parsedPath.context === "files" &&
      !(await hasStoredFileForUser(session.user.id, parsedPath.pathname))
    ) {
      return new Response(null, { status: 404 });
    }

    const provider = await getMediaStorageProvider();
    const blob = await provider.readBlob(
      parsedPath.pathname,
      request.headers.get("if-none-match") ?? undefined,
    );
    if (!blob) return new Response(null, { status: 404 });

    const headers = new Headers({ "cache-control": BLOB_CACHE_CONTROL });
    if (blob.etag) headers.set("etag", blob.etag);
    if (!blob.stream) return new Response(null, { status: 304, headers });

    headers.set("content-type", blob.contentType);
    headers.set("content-disposition", blob.contentDisposition);
    headers.set("content-length", String(blob.size));
    return new Response(blob.stream, { headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
