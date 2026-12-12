"use client";

import { useEffect } from "react";
import { RouteErrorState } from "@/components/shared/route-error-state";
import { resolveStoredTheme, validThemes } from "@/lib/theme";
import "./globals.css";

// Replaces the root layout when it fails, so it brings its own document,
// styles, and theme: next-themes isn't mounted here.
export default function GlobalError({ retry }: { retry: () => void }) {
  useEffect(() => {
    const theme = resolveStoredTheme();
    const root = document.documentElement;
    root.classList.remove(...validThemes);
    root.classList.add(theme);
    root.style.colorScheme = theme === "light" ? "light" : "dark";
  }, []);

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <title>Something went wrong · Notorium</title>
        <RouteErrorState retry={retry} />
      </body>
    </html>
  );
}
