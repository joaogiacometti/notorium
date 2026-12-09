import { FlashcardsManageLoading } from "@/components/flashcards/manage/flashcards-manage-loading";
import { FeaturePageShell } from "@/components/shared/feature-page-shell";

export default function FlashcardsLoading() {
  return (
    <FeaturePageShell title="Flashcards" icon="layers-3">
      <FlashcardsManageLoading />
    </FeaturePageShell>
  );
}
