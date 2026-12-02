import type { ReactNode } from "react";
import { AppPageContainer } from "@/components/shared/app-page-container";
import {
  type BreadcrumbIcon,
  PageTopBar,
} from "@/components/shared/page-top-bar";
import { cn } from "@/lib/utils";

interface FeaturePageShellProps {
  children: ReactNode;
  icon: BreadcrumbIcon;
  /** View switch shown in the top bar, beside the title. */
  switcher?: ReactNode;
  title: string;
  /**
   * Fits the page to the viewport at every width, so only the content's own
   * scroll region scrolls. Otherwise the page fits the viewport from `lg` and
   * scrolls as a whole below it.
   */
  fitViewport?: boolean;
}

export function FeaturePageShell({
  children,
  icon,
  switcher,
  title,
  fitViewport = false,
}: Readonly<FeaturePageShellProps>) {
  return (
    <>
      <PageTopBar
        breadcrumb={{ current: { label: title, icon } }}
        switcher={switcher}
      />
      <main
        className={
          fitViewport
            ? "h-[calc(100dvh-3.5rem-var(--app-mobile-header-height,0rem))] overflow-y-auto"
            : "lg:h-[calc(100svh-3.5rem)] lg:overflow-hidden"
        }
      >
        <AppPageContainer
          className={cn(
            "flex flex-col",
            // Below this height the page scrolls as a whole rather than
            // squeezing the content's scroll region to nothing.
            fitViewport ? "h-full min-h-128" : "lg:h-full lg:min-h-0",
          )}
        >
          <div
            className={
              fitViewport
                ? "flex min-h-0 flex-1 flex-col"
                : "lg:min-h-0 lg:flex-1"
            }
          >
            {children}
          </div>
        </AppPageContainer>
      </main>
    </>
  );
}
