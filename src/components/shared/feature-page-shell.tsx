import type { ReactNode } from "react";
import { AppPageContainer } from "@/components/shared/app-page-container";
import {
  type BreadcrumbIcon,
  PageTopBar,
} from "@/components/shared/page-top-bar";

interface FeaturePageShellProps {
  children: ReactNode;
  icon: BreadcrumbIcon;
  /** View switch shown in the top bar, beside the title. */
  switcher?: ReactNode;
  title: string;
}

/**
 * Frame for a section index (Home, Flashcards). The page fits the viewport at
 * every width and its content owns the one scroll region, so children fill
 * the height with `min-h-0 flex-1` and scroll inside.
 */
export function FeaturePageShell({
  children,
  icon,
  switcher,
  title,
}: Readonly<FeaturePageShellProps>) {
  return (
    <>
      <PageTopBar
        breadcrumb={{ current: { label: title, icon } }}
        switcher={switcher}
      />
      <main className="h-[calc(100dvh-3.5rem)] overflow-y-auto">
        {/* Below this height the page scrolls as a whole rather than
            squeezing the content's scroll region to nothing. */}
        <AppPageContainer className="flex h-full min-h-128 flex-col">
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </AppPageContainer>
      </main>
    </>
  );
}
