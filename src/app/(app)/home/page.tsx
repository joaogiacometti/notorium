import { NoDocumentOpen } from "@/components/documents/no-document-open";
import { PageTopBar } from "@/components/shared/page-top-bar";
import { getReviewActivityForUser } from "@/features/flashcard-review/activity";
import { requireSession } from "@/lib/auth/auth";
import { getResumeHref } from "../resume-href";

export default async function HomePage() {
  const { user } = await requireSession();
  const [resumeHref, days] = await Promise.all([
    getResumeHref(),
    getReviewActivityForUser(user.id, user.timeZone),
  ]);
  return (
    <>
      <PageTopBar breadcrumb={{ current: { label: "Home", icon: "home" } }} />
      <NoDocumentOpen resumeHref={resumeHref} days={days} />
    </>
  );
}
