import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { ThemeProvider } from "@/components/navbar/theme-provider";
import { ServiceWorkerRegister } from "@/components/shared/service-worker-register";
import { Toaster } from "@/components/ui/sonner";
import { getUserPreferredTheme } from "@/features/user/queries";
import { getOptionalSession } from "@/lib/auth/auth";
import {
  defaultThemeChromeColor,
  themeStorageKey,
  validThemes,
} from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Notorium",
  description:
    "A private knowledge editor for notes, PDFs, flashcards, and AI assistance",
  applicationName: "Notorium",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Notorium",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: defaultThemeChromeColor,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getOptionalSession();
  // Set by src/proxy.ts; next-themes renders an inline script before paint.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const userTheme = session
    ? await getUserPreferredTheme(session.user.id)
    : "system";

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme={userTheme}
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
          storageKey={themeStorageKey}
          themes={validThemes.filter((theme) => theme !== "system")}
        >
          {children}
          <Toaster />
          <SpeedInsights />
          <ServiceWorkerRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
