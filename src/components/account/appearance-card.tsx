"use client";

import { Check } from "lucide-react";
import { SettingsRow } from "@/components/account/settings-section";
import {
  ThemeScenePreview,
  themeLabelById,
} from "@/components/navbar/theme-options";
import { useThemeControl } from "@/components/navbar/use-theme-control";
import { type AppTheme, validThemes } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Appearance settings: app theme selection as preview tiles. Theme is persisted
 * through `useThemeControl`. The check icon's space is always reserved so
 * selecting a theme never shifts the label.
 */
export function AppearanceCard() {
  const { currentTheme, mounted, setAppTheme } = useThemeControl(true);

  function handleThemeChange(nextTheme: AppTheme) {
    void setAppTheme(nextTheme);
  }

  return (
    <SettingsRow
      title="Theme"
      description="Saved to your account and applied on every device."
      keywords="appearance dark light mode color"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {validThemes.map((themeId) => {
          const isSelected = mounted && themeId === currentTheme;

          return (
            <button
              key={themeId}
              type="button"
              onClick={() => handleThemeChange(themeId)}
              aria-pressed={isSelected}
              className="group flex flex-col rounded-lg text-left outline-none"
            >
              <ThemeScenePreview
                themeId={themeId}
                className={cn(
                  "h-20 outline-2 outline-offset-2 outline-transparent transition-colors group-hover:outline-border group-focus-visible:outline-ring",
                  isSelected && "outline-primary group-hover:outline-primary",
                )}
              />
              <span className="mt-2 flex items-center gap-1.5 text-sm font-medium">
                <Check
                  aria-hidden
                  className={cn(
                    "size-3.5 shrink-0 text-primary",
                    isSelected ? "opacity-100" : "opacity-0",
                  )}
                />
                {themeLabelById[themeId]}
              </span>
            </button>
          );
        })}
      </div>
    </SettingsRow>
  );
}
