/**
 * Soft, non-punitive study feedback cues synthesized with the Web Audio API.
 * Keeps every tone brief and gentle so confirmations stay below working-memory
 * disruption thresholds without bundling audio files.
 */

export type StudySound = "correct" | "partial" | "incorrect" | "complete";

type AudioContextConstructor = typeof AudioContext;

interface CachedAudio {
  ctor: AudioContextConstructor;
  context: AudioContext;
}

let cachedAudio: CachedAudio | null = null;

function getAudioContextConstructor(): AudioContextConstructor | null {
  const win = globalThis as typeof globalThis & {
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    return null;
  }

  if (
    cachedAudio &&
    cachedAudio.ctor === Ctor &&
    cachedAudio.context.state !== "closed"
  ) {
    return cachedAudio.context;
  }

  try {
    const context = new Ctor();
    cachedAudio = { ctor: Ctor, context };
    return context;
  } catch {
    return null;
  }
}

/**
 * Call synchronously inside a user gesture (for example, clicking Check before
 * an async AI-graded written answer resolves) so Safari/Chrome allow playback
 * when the verdict returns.
 *
 * @example
 * unlockStudyAudio();
 */
export function unlockStudyAudio(): void {
  const context = getAudioContext();
  if (context?.state !== "suspended") {
    return;
  }
  try {
    void context.resume().catch(() => {});
  } catch {
    // Audio playback is optional enhancement; never block study flow.
  }
}

interface ToneSpec {
  frequency: number;
  endFrequency?: number;
  offsetSec: number;
  durationSec: number;
  peakGain: number;
  type?: OscillatorType;
}

function scheduleTone(
  context: AudioContext,
  baseTime: number,
  tone: ToneSpec,
): void {
  const start = baseTime + tone.offsetSec;
  const end = start + tone.durationSec;
  const attack = Math.min(0.012, tone.durationSec * 0.25);

  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = tone.type ?? "sine";
  oscillator.frequency.setValueAtTime(tone.frequency, start);
  if (tone.endFrequency !== undefined) {
    oscillator.frequency.exponentialRampToValueAtTime(tone.endFrequency, end);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(tone.peakGain, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start(start);
  oscillator.stop(end + 0.01);
}

const SOUND_PATTERNS: Record<StudySound, readonly ToneSpec[]> = {
  // Warm two-note rising fifth (C5 -> G5), ~205ms total.
  correct: [
    { frequency: 523.25, offsetSec: 0, durationSec: 0.11, peakGain: 0.11 },
    { frequency: 783.99, offsetSec: 0.065, durationSec: 0.14, peakGain: 0.11 },
  ],
  // Gentle neutral mid tone (D5), ~150ms, distinct from right and wrong.
  partial: [
    {
      frequency: 587.33,
      offsetSec: 0,
      durationSec: 0.15,
      peakGain: 0.09,
      type: "triangle",
    },
  ],
  // Soft, muted low wooden tap (210Hz -> 150Hz), ~115ms, non-punitive.
  incorrect: [
    {
      frequency: 210,
      endFrequency: 150,
      offsetSec: 0,
      durationSec: 0.115,
      peakGain: 0.1,
    },
  ],
  // Gentle ascending major chord (C5 -> E5 -> G5 -> C6), ~410ms total.
  complete: [
    { frequency: 523.25, offsetSec: 0, durationSec: 0.18, peakGain: 0.09 },
    { frequency: 659.25, offsetSec: 0.07, durationSec: 0.19, peakGain: 0.09 },
    { frequency: 783.99, offsetSec: 0.14, durationSec: 0.2, peakGain: 0.09 },
    { frequency: 1046.5, offsetSec: 0.21, durationSec: 0.2, peakGain: 0.08 },
  ],
};

/**
 * Plays a synthesized study feedback cue. Safe to call in environments without
 * Web Audio support (SSR, jsdom, restricted browsers).
 *
 * @example
 * playStudySound("correct");
 */
export function playStudySound(sound: StudySound): void {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  const run = () => {
    const baseTime = context.currentTime;
    for (const tone of SOUND_PATTERNS[sound]) {
      scheduleTone(context, baseTime, tone);
    }
  };

  try {
    if (context.state === "suspended") {
      void context
        .resume()
        .then(run)
        .catch(() => {});
      return;
    }
    run();
  } catch {
    // Never interrupt studying if audio scheduling fails.
  }
}
