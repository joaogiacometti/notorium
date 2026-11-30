import type { FlashcardOptimizationSettings } from "@/features/flashcards/fsrs/types";

/**
 * Everything the account settings dialog renders, fetched lazily when the
 * dialog opens so no app page pays for these queries on every navigation.
 */
export interface AccountSettings {
  name: string;
  email: string;
  createdAt: string;
  timeZone: string;
  timeZoneOptions: string[];
  memberSince: string;
  newCardsPerDay: number;
  fsrsOptimization: FlashcardOptimizationSettings & {
    lastOptimizedOn: string | null;
  };
}
