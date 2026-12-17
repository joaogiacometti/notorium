import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reviewFlashcard } from "@/app/actions/flashcard-review";
import { SoundEffectsProvider } from "@/components/audio/sound-effects-provider";
import {
  makeCard,
  makeReviewState,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { QueryProvider } from "@/components/shared/query-provider";

const { playStudySoundMock, unlockStudyAudioMock } = vi.hoisted(() => ({
  playStudySoundMock: vi.fn(),
  unlockStudyAudioMock: vi.fn(),
}));

vi.mock("@/lib/audio/study-sounds", () => ({
  playStudySound: playStudySoundMock,
  unlockStudyAudio: unlockStudyAudioMock,
}));

vi.mock("@/app/actions/sound-effects", () => ({
  updateUserSoundEffects: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@/app/actions/flashcard-review", () => ({
  reviewFlashcard: vi.fn(),
  undoFlashcardReview: vi.fn(),
}));

vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardStudyLater: vi.fn(),
  setFlashcardsArchivedInReview: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardReviewState: vi.fn(),
}));

vi.mock("@/components/flashcards/dialogs/delete-flashcard-dialog", () => ({
  DeleteFlashcardDialog: () => null,
}));

vi.mock("@/components/flashcards/dialogs/reset-flashcard-dialog", () => ({
  ResetFlashcardDialog: () => null,
}));

vi.mock("@/components/flashcards/review/review-session-screen", () => ({
  ReviewSessionScreen: ({
    currentCard,
    onGrade,
  }: {
    currentCard: { id: string } | null;
    onGrade: (grade: "good") => void;
  }) => (
    <div>
      {currentCard ? (
        <button type="button" onClick={() => onGrade("good")}>
          Grade good
        </button>
      ) : (
        <span>All caught up</span>
      )}
    </div>
  ),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

describe("FlashcardReviewSession sound cues", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    playStudySoundMock.mockReset();
    unlockStudyAudioMock.mockReset();
    vi.mocked(reviewFlashcard).mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("keeps card grading silent and plays complete once the last due card finishes", async () => {
    const card1 = makeCard("card-1");
    const card2 = makeCard("card-2");
    vi.mocked(reviewFlashcard)
      .mockResolvedValueOnce({
        success: true,
        reviewedCardId: card1.id,
        reviewLogId: "log-1",
        flashcard: { ...card1, dueAt: new Date("2099-01-01T00:00:00.000Z") },
      })
      .mockResolvedValueOnce({
        success: true,
        reviewedCardId: card2.id,
        reviewLogId: "log-2",
        flashcard: { ...card2, dueAt: new Date("2099-01-01T00:00:00.000Z") },
      });

    await act(async () => {
      root.render(
        <QueryProvider>
          <SoundEffectsProvider userId="user-1" initialEnabled={true}>
            <FlashcardReviewSession
              initialState={makeReviewState(2, [card1, card2])}
              folders={[]}
            />
          </SoundEffectsProvider>
        </QueryProvider>,
      );
    });

    // Grading the first card stays silent.
    await act(async () => {
      container.querySelector("button")?.click();
    });
    expect(playStudySoundMock).not.toHaveBeenCalled();

    // Grading the last card finishes the session and plays complete once.
    await act(async () => {
      container.querySelector("button")?.click();
    });
    expect(unlockStudyAudioMock).toHaveBeenCalled();
    expect(playStudySoundMock).toHaveBeenCalledTimes(1);
    expect(playStudySoundMock).toHaveBeenCalledWith("complete");
  });

  it("stays silent when entering review with zero due cards", async () => {
    await act(async () => {
      root.render(
        <QueryProvider>
          <SoundEffectsProvider userId="user-1" initialEnabled={true}>
            <FlashcardReviewSession
              initialState={makeReviewState(0, [])}
              folders={[]}
            />
          </SoundEffectsProvider>
        </QueryProvider>,
      );
    });

    expect(container.textContent).toContain("All caught up");
    expect(playStudySoundMock).not.toHaveBeenCalled();
  });

  it("stays silent on completion when sound effects are muted", async () => {
    const card = makeCard("card-1");
    vi.mocked(reviewFlashcard).mockResolvedValueOnce({
      success: true,
      reviewedCardId: card.id,
      reviewLogId: "log-1",
      flashcard: { ...card, dueAt: new Date("2099-01-01T00:00:00.000Z") },
    });

    await act(async () => {
      root.render(
        <QueryProvider>
          <SoundEffectsProvider userId="user-1" initialEnabled={false}>
            <FlashcardReviewSession
              initialState={makeReviewState(1, [card])}
              folders={[]}
            />
          </SoundEffectsProvider>
        </QueryProvider>,
      );
    });

    await act(async () => {
      container.querySelector("button")?.click();
    });

    expect(playStudySoundMock).not.toHaveBeenCalled();
  });
});
