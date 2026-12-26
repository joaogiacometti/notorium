import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  LightningIcon,
  MountainsIcon,
} from "@phosphor-icons/react/ssr";
import type { IconComponent } from "@/components/shared/icon-component";
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import type { StatusTone } from "@/lib/ui/status-tones";

/** The one status tone per review grade, shared by grading and results. */
export const gradeTones: Record<ReviewGrade, StatusTone> = {
  again: "danger",
  hard: "warning",
  good: "info",
  easy: "success",
};

/** The icon per review grade, shared by grading and the session summary. */
export const gradeIcons: Record<ReviewGrade, IconComponent> = {
  again: ArrowCounterClockwiseIcon,
  hard: MountainsIcon,
  good: CheckIcon,
  easy: LightningIcon,
};
