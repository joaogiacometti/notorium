"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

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
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 motion-safe:animate-spin" />,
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
