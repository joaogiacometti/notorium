import type { FlashcardReviewLogEntity } from "@/features/flashcard-review/types";

export const minimumOptimizationReviewCount = 64;

type FsrsBindingReviewConstructor = new (
  rating: number,
  deltaT: number,
) => FsrsBindingReviewInstance;

interface FsrsBindingReviewInstance {
  readonly rating: number;
  readonly deltaT: number;
}

type FsrsBindingItemConstructor = new (
  reviews: FsrsBindingReviewInstance[],
) => FsrsBindingItemInstance;

interface FsrsBindingItemInstance {
  readonly reviews: FsrsBindingReviewInstance[];
}

interface FsrsBindingModule {
  FSRSBindingItem: FsrsBindingItemConstructor;
  FSRSBindingReview: FsrsBindingReviewConstructor;
  computeParameters: (
    trainSet: FsrsBindingItemInstance[],
    options: {
      modelVersion: "FSRS-7";
      enableShortTerm: boolean;
      timeout?: number;
    },
  ) => Promise<number[]>;
}

async function getFsrsBindingModule(): Promise<FsrsBindingModule> {
  return (await import(
    "@open-spaced-repetition/binding"
  )) as unknown as FsrsBindingModule;
}

function mapRatingToBindingRating(
  rating: FlashcardReviewLogEntity["rating"],
): number {
  if (rating === "again") return 1;
  if (rating === "hard") return 2;
  if (rating === "good") return 3;
  return 4;
}

const millisecondsPerDay = 24 * 60 * 60 * 1000;
// Matches fsrs-rs's default sequence cap (1024 reviews after the last reset).
const maxOptimizationReviewsPerHistory = 1024;

// FSRS-7 trains on fractional days between actual review times; the first
// review of a history has no elapsed time.
function getElapsedDays(cardLogs: FlashcardReviewLogEntity[]): number[] {
  return cardLogs.map((log, index) => {
    const previous = cardLogs[index - 1];
    return previous
      ? Math.max(
          0,
          (log.reviewedAt.getTime() - previous.reviewedAt.getTime()) /
            millisecondsPerDay,
        )
      : 0;
  });
}

function compareLogsChronologically(
  left: FlashcardReviewLogEntity,
  right: FlashcardReviewLogEntity,
): number {
  return (
    left.reviewedAt.getTime() - right.reviewedAt.getTime() ||
    left.createdAt.getTime() - right.createdAt.getTime()
  );
}

// Follow upstream fsrs-rs / Anki: when a card is reset, ignore logs before the
// latest reset so stale or discarded history does not skew parameter tuning.
// A review starting from "new" is the card's first, ever or since a reset.
function trimToLatestLifecycle(
  cardLogs: FlashcardReviewLogEntity[],
): FlashcardReviewLogEntity[] {
  const start = Math.max(
    0,
    cardLogs.findLastIndex(
      (log) => log.previousSchedulingState?.state === "new",
    ),
  );
  return cardLogs.slice(start, start + maxOptimizationReviewsPerHistory);
}

// Each question of a card is one memory, so its reviews form one history.
function groupLogsByCard(logs: FlashcardReviewLogEntity[]) {
  const logsByQuestion = new Map<string, FlashcardReviewLogEntity[]>();

  for (const log of logs) {
    const question = `${log.flashcardId}:${log.part}`;
    const existingLogs = logsByQuestion.get(question);
    if (existingLogs) {
      existingLogs.push(log);
      continue;
    }

    logsByQuestion.set(question, [log]);
  }

  return [...logsByQuestion.values()].map((cardLogs) =>
    trimToLatestLifecycle([...cardLogs].sort(compareLogsChronologically)),
  );
}

async function buildTrainingSet(cardHistories: FlashcardReviewLogEntity[][]) {
  const { FSRSBindingItem, FSRSBindingReview } = await getFsrsBindingModule();
  const trainingSet: FsrsBindingItemInstance[] = [];

  for (const cardLogs of cardHistories) {
    const elapsedDays = getElapsedDays(cardLogs);
    const reviews = cardLogs.map(
      (log, index) =>
        new FSRSBindingReview(
          mapRatingToBindingRating(log.rating),
          elapsedDays[index] ?? 0,
        ),
    );

    if (reviews.length < 2) {
      continue;
    }

    for (let index = 1; index < reviews.length; index++) {
      const slice = reviews.slice(0, index + 1);
      // The binding rejects items without a review after elapsed time, such
      // as slices of reviews recorded at the same instant.
      if (slice.some((r) => r.deltaT > 0)) {
        trainingSet.push(new FSRSBindingItem(slice));
      }
    }
  }

  return trainingSet;
}

export async function optimizeFsrsParameters(
  logs: FlashcardReviewLogEntity[],
): Promise<{ weights: number[]; reviewCount: number } | null> {
  const cardHistories = groupLogsByCard(logs);
  const reviewCount = cardHistories.flat().length;
  if (reviewCount < minimumOptimizationReviewCount) {
    return null;
  }

  const trainingSet = await buildTrainingSet(cardHistories);

  if (trainingSet.length === 0) {
    return null;
  }

  const { computeParameters } = await getFsrsBindingModule();
  const weights = await computeParameters(trainingSet, {
    modelVersion: "FSRS-7",
    enableShortTerm: true,
    timeout: 10_000,
  });

  return { weights, reviewCount };
}
