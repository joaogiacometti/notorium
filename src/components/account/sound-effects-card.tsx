"use client";

import { SettingsRow } from "@/components/account/settings-section";
import { useSoundEffects } from "@/components/audio/sound-effects-provider";
import { Switch } from "@/components/ui/switch";

/**
 * Appearance settings row for study sound effects. Syncs to the account on
 * change and plays a soft preview when turned on.
 *
 * @example <SoundEffectsCard />
 */
export function SoundEffectsCard() {
  const { enabled, setEnabled } = useSoundEffects();

  return (
    <SettingsRow
      title="Sound effects"
      htmlFor="sound-effects-switch"
      description="Subtle cues for quiz checks and finished study sessions."
      keywords="audio sound mute volume chime feedback quiz review"
      control={
        <Switch
          id="sound-effects-switch"
          checked={enabled}
          onCheckedChange={(checked) => void setEnabled(checked)}
        />
      }
    />
  );
}
