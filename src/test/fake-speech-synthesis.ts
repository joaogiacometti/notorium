import { vi } from "vitest";

class FakeSpeechSynthesisUtterance {
  lang = "";

  constructor(readonly text: string) {}
}

/**
 * Stands in for the browser's `speechSynthesis` in jsdom tests, which has
 * none. `speaking` is what is being read aloud right now; `cancel` silences
 * it, and every `speak` is recorded with its language.
 *
 * @example
 * const speech = new FakeSpeechSynthesis().install();
 * speakSomething();
 * expect(speech.speaking?.text).toBe("Hello");
 */
export class FakeSpeechSynthesis {
  readonly spoken: FakeSpeechSynthesisUtterance[] = [];
  speaking: FakeSpeechSynthesisUtterance | null = null;

  speak(utterance: FakeSpeechSynthesisUtterance): void {
    this.spoken.push(utterance);
    this.speaking = utterance;
  }

  cancel(): void {
    this.speaking = null;
  }

  /** Installs the fake globally; undo with `vi.unstubAllGlobals()`. */
  install(): this {
    vi.stubGlobal("speechSynthesis", this);
    vi.stubGlobal("SpeechSynthesisUtterance", FakeSpeechSynthesisUtterance);
    return this;
  }
}
