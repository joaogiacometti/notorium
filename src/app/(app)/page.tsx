import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NoDocumentOpen } from "@/components/documents/no-document-open";
import { PageTopBar } from "@/components/shared/page-top-bar";
import { getDocumentFolderIdForUser } from "@/features/documents/queries";
import { requireSession } from "@/lib/auth/auth";
import {
  getDocumentDetailHref,
  withSearchParams,
} from "@/lib/navigation/detail-page-back-link";
import {
  LAST_DOCUMENT_COOKIE,
  parseLastDocument,
} from "@/lib/navigation/last-document";

interface RootPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Reopens the last document this browser opened, else shows an empty state.
 * The query string is kept so deep links like `/?settings=account` still work.
 */
export default async function RootPage({
  searchParams,
}: Readonly<RootPageProps>) {
  const [session, cookieStore] = await Promise.all([
    requireSession(),
    cookies(),
  ]);
  const last = parseLastDocument(cookieStore.get(LAST_DOCUMENT_COOKIE)?.value);
  const folderId = last
    ? await getDocumentFolderIdForUser(session.user.id, last)
    : null;

  if (last && folderId) {
    redirect(
      withSearchParams(
        getDocumentDetailHref({ ...last, folderId }),
        await searchParams,
      ),
    );
  }

  return (
    <>
      <PageTopBar />
      <NoDocumentOpen />
    </>
  );
}
