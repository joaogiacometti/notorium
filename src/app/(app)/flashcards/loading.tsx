import { FlashcardsManageLoading } from "@/components/flashcards/manage/flashcards-manage-loading";
import { FeaturePageShell } from "@/components/shared/feature-page-shell";

export default function FlashcardsLoading() {
  return (
    <FeaturePageShell title="Flashcards" icon="flashcards">
      <FlashcardsManageLoading />
    </FeaturePageShell>
  );
}
