import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";

interface DocumentAutosaveFeedbackProps {
  isSaving: boolean;
  hasError: boolean;
  isInvalid: boolean;
  retry: () => void;
}

export function DocumentAutosaveFeedback({
  isSaving,
  hasError,
  isInvalid,
  retry,
}: Readonly<DocumentAutosaveFeedbackProps>) {
  // Retrying can't save an invalid draft; the field error says what to fix.
  if (isInvalid && !isSaving)
    return (
      <p
        role="status"
        className="px-1 text-xs leading-9 text-muted-foreground sm:text-sm"
      >
        Not saved
      </p>
    );
  if (!isSaving && !hasError) return null;
  return (
    <div role="status" className="text-sm text-muted-foreground">
      {/* h-9 matches the size-9 top-bar actions beside it. */}
      <Button
        type="button"
        variant="outline"
        className="h-9"
        disabled={isSaving}
        onClick={retry}
      >
        <AsyncButtonContent
          pending={isSaving}
          idleLabel="Retry save"
          pendingLabel="Saving…"
        />
      </Button>
    </div>
  );
}
