import { redirect } from "next/navigation";
import { withSearchParams } from "@/lib/navigation/detail-page-back-link";
import type { PageParams } from "@/lib/navigation/page-params";
import { getResumeHref } from "./resume-href";

interface RootPageProps {
  searchParams: Promise<PageParams>;
}

/**
 * Reopens the last document this browser opened, else the study home.
 * The query string is kept so deep links like `/?settings=account` still work.
 */
export default async function RootPage({
  searchParams,
}: Readonly<RootPageProps>) {
  const href = (await getResumeHref()) ?? "/home";
  redirect(withSearchParams(href, await searchParams));
}
