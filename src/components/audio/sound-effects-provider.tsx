"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { updateUserSoundEffects } from "@/app/actions/sound-effects";
import {
  playStudySound,
  type StudySound,
  unlockStudyAudio,
} from "@/lib/audio/study-sounds";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface SoundEffectsContextValue {
  enabled: boolean;
  setEnabled: (nextEnabled: boolean) => Promise<void>;
  play: (sound: StudySound) => void;
  unlock: () => void;
}

const SoundEffectsContext = createContext<SoundEffectsContextValue>({
  enabled: true,
  setEnabled: async () => {},
  play: () => {},
  unlock: () => {},
});

/**
 * Reads and toggles the account's study sound effects preference, and plays
 * cues when enabled.
 *
 * @example
 * const { enabled, setEnabled, play } = useSoundEffects();
 */
export function useSoundEffects(): SoundEffectsContextValue {
  return useContext(SoundEffectsContext);
}

interface SoundEffectsProviderProps {
  userId: string;
  initialEnabled: boolean;
  children: ReactNode;
}

/**
 * Holds the user's sound-effects setting across Settings, Quizzes, and Review,
 * updating optimistically and rolling back with an error toast if saving fails.
 *
 * @example
 * <SoundEffectsProvider userId={userId} initialEnabled={true}>{children}</SoundEffectsProvider>
 */
export function SoundEffectsProvider({
  userId,
  initialEnabled,
  children,
}: Readonly<SoundEffectsProviderProps>) {
  const [enabled, setEnabledState] = useState(initialEnabled);
  const enabledRef = useRef(initialEnabled);
  const confirmedRef = useRef(initialEnabled);
  const requestIdRef = useRef(0);

  function applyEnabled(value: boolean) {
    enabledRef.current = value;
    setEnabledState(value);
  }

  async function setEnabled(nextEnabled: boolean) {
    if (nextEnabled === enabledRef.current) {
      return;
    }

    applyEnabled(nextEnabled);
    if (nextEnabled) {
      playStudySound("correct");
    }

    if (userId.length === 0) {
      confirmedRef.current = nextEnabled;
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    try {
      const result = await updateUserSoundEffects({ enabled: nextEnabled });
      if (result.success) {
        confirmedRef.current = nextEnabled;
        return;
      }
      if (requestIdRef.current === requestId) {
        applyEnabled(confirmedRef.current);
        toast.error(resolveActionErrorMessage(result));
      }
    } catch {
      if (requestIdRef.current === requestId) {
        applyEnabled(confirmedRef.current);
        toast.error("Couldn't save sound setting. Please try again.");
      }
    }
  }

  function play(sound: StudySound) {
    if (enabledRef.current) {
      playStudySound(sound);
    }
  }

  function unlock() {
    if (enabledRef.current) {
      unlockStudyAudio();
    }
  }

  return (
    <SoundEffectsContext.Provider value={{ enabled, setEnabled, play, unlock }}>
      {children}
    </SoundEffectsContext.Provider>
  );
}
