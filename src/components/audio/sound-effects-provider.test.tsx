import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundEffectsCard } from "@/components/account/sound-effects-card";
import { SoundEffectsProvider } from "@/components/audio/sound-effects-provider";

const { updateUserSoundEffectsMock, playStudySoundMock, unlockStudyAudioMock } =
  vi.hoisted(() => ({
    updateUserSoundEffectsMock: vi.fn(),
    playStudySoundMock: vi.fn(),
    unlockStudyAudioMock: vi.fn(),
  }));

vi.mock("@/app/actions/sound-effects", () => ({
  updateUserSoundEffects: updateUserSoundEffectsMock,
}));

vi.mock("@/lib/audio/study-sounds", () => ({
  playStudySound: playStudySoundMock,
  unlockStudyAudio: unlockStudyAudioMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

describe("SoundEffectsProvider and Settings row", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    updateUserSoundEffectsMock.mockReset();
    updateUserSoundEffectsMock.mockResolvedValue({ success: true });
    playStudySoundMock.mockReset();
    unlockStudyAudioMock.mockReset();
    vi.mocked(toast.error).mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("saves changes from Settings and previews only when turning sound on", async () => {
    await act(async () => {
      root.render(
        <SoundEffectsProvider userId="user-1" initialEnabled={true}>
          <SoundEffectsCard />
        </SoundEffectsProvider>,
      );
    });

    const settingsSwitch =
      container.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(settingsSwitch?.getAttribute("aria-checked")).toBe("true");

    // Turning sound off saves without playing a preview.
    await act(async () => {
      settingsSwitch?.click();
    });

    expect(updateUserSoundEffectsMock).toHaveBeenCalledWith({ enabled: false });
    expect(playStudySoundMock).not.toHaveBeenCalled();
    expect(settingsSwitch?.getAttribute("aria-checked")).toBe("false");

    // Turning sound back on saves and plays a soft preview chime.
    await act(async () => {
      settingsSwitch?.click();
    });

    expect(updateUserSoundEffectsMock).toHaveBeenLastCalledWith({
      enabled: true,
    });
    expect(playStudySoundMock).toHaveBeenCalledWith("correct");
    expect(settingsSwitch?.getAttribute("aria-checked")).toBe("true");
  });

  it("rolls back and toasts an error when saving fails", async () => {
    updateUserSoundEffectsMock.mockResolvedValueOnce({
      success: false,
      errorCode: "common.generic",
    });

    await act(async () => {
      root.render(
        <SoundEffectsProvider userId="user-1" initialEnabled={true}>
          <SoundEffectsCard />
        </SoundEffectsProvider>,
      );
    });

    const settingsSwitch =
      container.querySelector<HTMLButtonElement>('[role="switch"]');
    await act(async () => {
      settingsSwitch?.click();
    });

    expect(settingsSwitch?.getAttribute("aria-checked")).toBe("true");
    expect(toast.error).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
  });
});
