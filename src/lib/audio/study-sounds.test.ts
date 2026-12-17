import { afterEach, describe, expect, it } from "vitest";
import {
  playStudySound,
  type StudySound,
  unlockStudyAudio,
} from "@/lib/audio/study-sounds";

interface ScheduledNote {
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  startedAt: number;
  stoppedAt: number;
}

class FakeAudioParam {
  values: Array<{ method: string; value: number; time: number }> = [];

  setValueAtTime(value: number, time: number) {
    this.values.push({ method: "set", value, time });
  }

  linearRampToValueAtTime(value: number, time: number) {
    this.values.push({ method: "linear", value, time });
  }

  exponentialRampToValueAtTime(value: number, time: number) {
    this.values.push({ method: "exp", value, time });
  }
}

class FakeOscillator {
  type: OscillatorType = "sine";
  frequency = new FakeAudioParam();
  startedAt = -1;
  stoppedAt = -1;

  connect() {}

  start(time: number) {
    this.startedAt = time;
  }

  stop(time: number) {
    this.stoppedAt = time;
  }
}

class FakeGainNode {
  gain = new FakeAudioParam();

  connect() {}
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = "running";
  currentTime = 1;
  destination = {};
  oscillators: FakeOscillator[] = [];
  resumeCalls = 0;

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator() {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }

  createGain() {
    return new FakeGainNode();
  }

  async resume() {
    this.resumeCalls += 1;
    this.state = "running";
  }

  scheduledNotes(): ScheduledNote[] {
    return this.oscillators.map((osc) => ({
      type: osc.type,
      startFreq: osc.frequency.values[0]?.value ?? 0,
      endFreq: osc.frequency.values.find((v) => v.method === "exp")?.value,
      startedAt: osc.startedAt,
      stoppedAt: osc.stoppedAt,
    }));
  }
}

describe("study-sounds", () => {
  const originalAudioContext = globalThis.AudioContext;

  afterEach(() => {
    for (const instance of FakeAudioContext.instances) {
      instance.state = "closed";
    }
    FakeAudioContext.instances = [];
    if (originalAudioContext === undefined) {
      Reflect.deleteProperty(globalThis, "AudioContext");
    } else {
      globalThis.AudioContext = originalAudioContext;
    }
  });

  it("no-ops cleanly when Web Audio is unavailable", () => {
    Reflect.deleteProperty(globalThis, "AudioContext");

    expect(() => unlockStudyAudio()).not.toThrow();
    expect(() => playStudySound("correct")).not.toThrow();
  });

  it.each<{ sound: StudySound; expectedNotes: number }>([
    { sound: "correct", expectedNotes: 2 },
    { sound: "partial", expectedNotes: 1 },
    { sound: "incorrect", expectedNotes: 1 },
    { sound: "complete", expectedNotes: 4 },
  ])("synthesizes distinct notes for $sound", ({ sound, expectedNotes }) => {
    globalThis.AudioContext =
      FakeAudioContext as unknown as typeof AudioContext;

    playStudySound(sound);

    const ctx = FakeAudioContext.instances.at(-1);
    expect(ctx).toBeDefined();
    const notes = ctx?.scheduledNotes() ?? [];
    expect(notes).toHaveLength(expectedNotes);
    for (const note of notes) {
      expect(note.startFreq).toBeGreaterThan(0);
      expect(note.stoppedAt).toBeGreaterThan(note.startedAt);
    }
  });

  it("resumes a suspended AudioContext when unlocked and before playing", async () => {
    class SuspendedAudioContext extends FakeAudioContext {
      override state: AudioContextState = "suspended";
    }
    globalThis.AudioContext =
      SuspendedAudioContext as unknown as typeof AudioContext;

    unlockStudyAudio();
    const ctx = FakeAudioContext.instances.at(-1);
    expect(ctx?.resumeCalls).toBe(1);

    // Put back to suspended to verify playStudySound resumes before scheduling.
    if (ctx) {
      ctx.state = "suspended";
    }
    playStudySound("correct");
    await Promise.resolve();

    expect(ctx?.resumeCalls).toBe(2);
    expect(ctx?.scheduledNotes()).toHaveLength(2);
  });
});
