"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { ThemeColorMeta } from "@/components/navbar/theme-color-meta";
import type { AppTheme } from "@/lib/theme";

interface ThemeProviderProps
  extends Omit<
    React.ComponentProps<typeof NextThemesProvider>,
    "defaultTheme"
  > {
  accountId: string | null;
  defaultTheme: AppTheme;
}

/**
 * Wraps next-themes and installs Notorium's document-level theme effects.
 *
 * @example
 * <ThemeProvider accountId={null} defaultTheme="system" attribute="class">...</ThemeProvider>
 */
export function ThemeProvider({
  accountId,
  defaultTheme,
  children,
  ...props
}: Readonly<ThemeProviderProps>) {
  return (
    <NextThemesProvider defaultTheme={defaultTheme} {...props}>
      <ThemeColorMeta accountId={accountId} accountTheme={defaultTheme} />
      {children}
    </NextThemesProvider>
  );
}
