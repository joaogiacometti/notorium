"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * Fallback for route error boundaries; `retry` re-fetches the failed segment.
 * Never shows the error: client messages can carry private content.
 */
export function RouteErrorState({ retry }: { retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-svh w-full flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="text-sm text-muted-foreground">
          This page couldn&apos;t load. Try again, or go home.
        </p>
      </div>
      <div className="flex gap-2">
        <Button onClick={retry}>Try again</Button>
        <Button variant="outline" asChild>
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
