import { AlertCircle, Check, Loader2, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface DocumentAutosaveFeedbackProps {
  isSaving: boolean;
  isSaved?: boolean;
  hasError: boolean;
  isInvalid: boolean;
  retry: () => void;
}

/**
 * Quiet top-bar autosave status: a `size-9` icon slot while saving, just
 * saved, or invalid, and a visible Retry action only when a save fails.
 *
 * @example
 * <DocumentAutosaveFeedback {...autosave} />
 */
export function DocumentAutosaveFeedback({
  isSaving,
  isSaved = false,
  hasError,
  isInvalid,
  retry,
}: Readonly<DocumentAutosaveFeedbackProps>) {
  if (isSaving) {
    return (
      <AutosaveStatusIcon
        label="Saving changes"
        icon={
          <Loader2
            aria-hidden="true"
            className="size-4 text-muted-foreground motion-safe:animate-spin"
          />
        }
      />
    );
  }
  // Retrying can't save an invalid draft; the field error says what to fix.
  if (isInvalid) {
    return (
      <AutosaveStatusIcon
        label="Not saved"
        icon={
          <AlertCircle
            aria-hidden="true"
            className={cn("size-4", getStatusToneClasses("warning").text)}
          />
        }
      />
    );
  }
  if (hasError) {
    return (
      <div role="status">
        {/* h-9 matches the size-9 top-bar actions beside it. */}
        <Button type="button" variant="outline" className="h-9" onClick={retry}>
          <RotateCw aria-hidden="true" className="size-3.5" />
          Retry
        </Button>
      </div>
    );
  }
  if (isSaved) {
    return (
      <AutosaveStatusIcon
        label="Saved"
        icon={
          <Check
            aria-hidden="true"
            className="size-4 text-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150"
          />
        }
      />
    );
  }
  return null;
}

function AutosaveStatusIcon({
  label,
  icon,
}: Readonly<{ label: string; icon: ReactNode }>) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role="status"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md"
          >
            {icon}
            <span className="sr-only">{label}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
