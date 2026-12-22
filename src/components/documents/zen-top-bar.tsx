import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { PageTopBarTitle } from "@/components/shared/page-top-bar-title";
import { cn } from "@/lib/utils";

interface ZenTopBarProps {
  title: string;
  actions: ReactNode;
  className?: string;
}

/**
 * Stands in for `PageTopBar` while a document is in zen mode: the title and
 * the same actions, without the folder or a border.
 *
 * @example {isZenMode ? <ZenTopBar title={title} actions={actions} /> : null}
 */
export function ZenTopBar({
  title,
  actions,
  className,
}: Readonly<ZenTopBarProps>) {
  return (
    <div
      className={cn(
        "flex h-14 shrink-0 items-center gap-2 px-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      <PageTopBarTitle label={title} />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions}
        <AssistantLauncherButton />
      </div>
    </div>
  );
}
