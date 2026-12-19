"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import {
  type AppTheme,
  clearStoredTheme,
  isAppTheme,
  resolveThemeChromeColor,
} from "@/lib/theme";

const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]';

interface ThemeColorMetaProps {
  accountId?: string | null;
  accountTheme?: AppTheme;
}

/**
 * Keeps browser and PWA chrome aligned with the active app theme, resets
 * a retired stored theme to the system default, and applies the next
 * account's theme when auth actions navigate without reloading the root layout.
 *
 * @example
 * <ThemeColorMeta accountId={session?.user.id ?? null} accountTheme={userTheme} />
 */
export function ThemeColorMeta({
  accountId = null,
  accountTheme = "system",
}: Readonly<ThemeColorMetaProps>) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const previousAccountIdRef = useRef(accountId);

  useEffect(() => {
    if (previousAccountIdRef.current === accountId) {
      return;
    }
    previousAccountIdRef.current = accountId;

    if (accountId === null) {
      setTheme("system");
      clearStoredTheme();
    } else {
      setTheme(accountTheme);
    }
  }, [accountId, accountTheme, setTheme]);

  useEffect(() => {
    if (theme && !isAppTheme(theme)) {
      setTheme("system");
    }
  }, [theme, setTheme]);

  useEffect(() => {
    const chromeColor = resolveThemeChromeColor(theme, resolvedTheme);
    const existingMeta =
      document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
    const themeColorMeta = existingMeta ?? document.createElement("meta");

    themeColorMeta.name = "theme-color";
    themeColorMeta.content = chromeColor;

    if (!existingMeta) {
      document.head.appendChild(themeColorMeta);
    }
  }, [theme, resolvedTheme]);

  return null;
}
