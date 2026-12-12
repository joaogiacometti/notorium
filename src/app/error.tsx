"use client";

import { RouteErrorState } from "@/components/shared/route-error-state";

// Catches failures in the (app) and (auth) layouts, which their own error.tsx
// can't: a boundary never wraps the layout of its own segment.
export default function RootError({ retry }: { retry: () => void }) {
  return <RouteErrorState retry={retry} />;
}
