"use client";

import {
  CheckCircleIcon,
  InfoIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react/ssr";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Spinner } from "@/components/ui/spinner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  const resolvedTheme =
    theme === "light" || theme === "system" ? theme : "dark";

  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      // Sonner's default offsets, plus room a page reserves for controls on
      // its bottom edge through --toast-inset-bottom (see globals.css).
      offset={{ bottom: "calc(24px + var(--toast-inset-bottom, 0px))" }}
      mobileOffset={{ bottom: "calc(16px + var(--toast-inset-bottom, 0px))" }}
      // Sonner gives each icon a 16px box.
      icons={{
        success: <CheckCircleIcon aria-hidden className="size-4" />,
        info: <InfoIcon aria-hidden className="size-4" />,
        warning: <WarningIcon aria-hidden className="size-4" />,
        error: <XCircleIcon aria-hidden className="size-4" />,
        loading: <Spinner className="size-4" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
