import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

interface FlashcardsLoadingShellProps {
  children: ReactNode;
}

/**
 * Body skeleton for the review view. Mirrors `FlashcardsPageClient`: the
 * folder scope-filter row above the review hub. The page top bar and view
 * switch come from the route `loading.tsx` shell, and the manage view keeps
 * its folder filter in its own toolbar skeleton.
 */
export function FlashcardsLoadingShell({
  children,
}: Readonly<FlashcardsLoadingShellProps>) {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
      data-testid="flashcards-loading-shell"
    >
      <Skeleton className="h-9 w-full max-w-xs rounded-md" />
      {children}
    </div>
  );
}
