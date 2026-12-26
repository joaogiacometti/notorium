import { PaletteIcon, UserIcon } from "@phosphor-icons/react/ssr";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { IconComponent } from "@/components/shared/icon-component";

/** Stable section keys; also used as the `?settings=` deep-link value. */
export type SettingsSectionId = "account" | "appearance" | "flashcards";

export interface SettingsSection {
  id: SettingsSectionId;
  label: string;
  icon: IconComponent;
}

/** Sidebar entries for the settings dialog, in display order. */
export const settingsSections: SettingsSection[] = [
  {
    id: "account",
    label: "Account",
    icon: UserIcon,
  },
  {
    id: "appearance",
    label: "Appearance",
    icon: PaletteIcon,
  },
  {
    id: "flashcards",
    label: "Flashcards",
    icon: CONCEPT_ICONS.flashcards,
  },
];

/**
 * Resolve a raw `?settings=` value to a known section, falling back to the
 * Account section so a malformed deep link still opens somewhere sensible.
 *
 * @example
 * resolveSettingsSection("flashcards"); // "flashcards"
 * resolveSettingsSection("bogus"); // "account"
 */
export function resolveSettingsSection(
  value: string | null,
): SettingsSectionId {
  const match = settingsSections.find((section) => section.id === value);
  return match?.id ?? "account";
}
