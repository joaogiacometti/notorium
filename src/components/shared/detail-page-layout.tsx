import type { ReactNode } from "react";
import {
  AppPageContainer,
  type AppPageContainerMaxWidth,
} from "@/components/shared/app-page-container";
import { type Breadcrumb, PageTopBar } from "@/components/shared/page-top-bar";

interface DetailPageLayoutProps {
  breadcrumb: Breadcrumb;
  /** Page-level actions shown in the top bar before the assistant launcher. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Centered content width. Detail pages default to `5xl` (see architecture docs). */
  maxWidth?: AppPageContainerMaxWidth;
}

/**
 * Canonical wrapper for card/detail pages: a sticky {@link PageTopBar}
 * header above an {@link AppPageContainer}-centered body. Extracting this
 * keeps every detail surface (flashcard, quiz, admin) structured
 * the same way instead of each repeating the `PageTopBar + AppPageContainer`
 * fragment.
 *
 * @example
 * <DetailPageLayout
 *   breadcrumb={{ current: { label: "Admin", icon: "shield" } }}
 *   actions={<ActionsMenu />}
 *   maxWidth="3xl"
 * >
 *   <FlashcardEditor />
 * </DetailPageLayout>
 */
export function DetailPageLayout({
  breadcrumb,
  actions,
  children,
  className,
  maxWidth = "5xl",
}: Readonly<DetailPageLayoutProps>) {
  return (
    <>
      <PageTopBar breadcrumb={breadcrumb} actions={actions} />
      <AppPageContainer maxWidth={maxWidth} className={className}>
        {children}
      </AppPageContainer>
    </>
  );
}
