"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  optimizeFlashcardScheduler,
  resetFlashcardSchedulerOptimization,
  updateFsrsOptimizationPreferences,
} from "@/app/actions/account";
import { SettingsRow } from "@/components/account/settings-section";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { AccountSettings } from "@/features/account/types";
import { invalidateAccountSettings } from "@/lib/client-cache/invalidation";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface FlashcardOptimizationCardProps {
  settings: AccountSettings["fsrsOptimization"];
}

export function FlashcardOptimizationCard({
  settings,
}: Readonly<FlashcardOptimizationCardProps>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [resetOpen, setResetOpen] = useState(false);
  const [isOptimizing, startOptimization] = useTransition();
  const [isResetting, startReset] = useTransition();
  const [isSaving, startSaving] = useTransition();
  // Mirrors the saved value so the switch responds immediately; reverted if
  // the save fails.
  const [automaticEnabled, setAutomaticEnabled] = useState(
    settings.automaticOptimizationEnabled,
  );

  async function handleOptimizeNow() {
    startOptimization(async () => {
      const result = await optimizeFlashcardScheduler();
      if (result.success) {
        toast.success("Scheduler optimized.");
        router.refresh();
        await invalidateAccountSettings(queryClient);
        return;
      }

      toast.error(resolveActionErrorMessage(result));
    });
  }

  function handleReset() {
    startReset(async () => {
      const result = await resetFlashcardSchedulerOptimization();
      if (result.success) {
        setResetOpen(false);
        toast.success("Scheduler reset to defaults.");
        router.refresh();
        await invalidateAccountSettings(queryClient);
        return;
      }

      toast.error(resolveActionErrorMessage(result));
    });
  }

  function handleAutomaticChange(enabled: boolean) {
    setAutomaticEnabled(enabled);
    startSaving(async () => {
      const result = await updateFsrsOptimizationPreferences({
        automaticOptimizationEnabled: enabled,
      });
      if (result.success) {
        router.refresh();
        await invalidateAccountSettings(queryClient);
        return;
      }

      setAutomaticEnabled(!enabled);
      toast.error(resolveActionErrorMessage(result));
    });
  }

  const busy = isOptimizing || isResetting;

  return (
    <>
      <SettingsRow
        title="Optimize scheduler"
        description={
          <>
            <p>
              FSRS learns from your review history to predict when you'll forget
              each card.
            </p>
            <p className="mt-1 text-xs tabular-nums">
              Last optimized {settings.lastOptimizedOn ?? "never"} ·{" "}
              {settings.reviewCount} reviews logged ·{" "}
              {settings.optimizedReviewCount} used in last run
            </p>
          </>
        }
        keywords="fsrs flashcard scheduler optimization review last optimized"
        control={
          <Button
            type="button"
            variant="outline"
            onClick={handleOptimizeNow}
            disabled={busy}
          >
            <AsyncButtonContent
              pending={isOptimizing}
              idleLabel="Optimize now"
              pendingLabel="Optimizing…"
            />
          </Button>
        }
      />

      <SettingsRow
        title="Automatic optimization"
        description="Re-optimize every 30 days when the scheduled workflow runs."
        keywords="fsrs flashcard scheduler auto"
        control={
          <Switch
            id="automatic-optimization-toggle"
            aria-label="Automatic optimization"
            checked={automaticEnabled}
            onCheckedChange={handleAutomaticChange}
            disabled={isSaving}
          />
        }
      />

      <SettingsRow
        title="Default scheduler"
        description="Discard the optimized tuning. Review history and card progress are kept."
        keywords="fsrs flashcard scheduler reset defaults"
        control={
          <Button
            type="button"
            variant="outline"
            onClick={() => setResetOpen(true)}
            disabled={busy}
          >
            Reset to defaults
          </Button>
        }
      />

      <ActionConfirmationDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset to defaults"
        description="Resetting will discard the current optimized FSRS tuning and restore the default scheduler. Your review history and flashcard progress will be kept."
        confirmLabel="Reset to defaults"
        pendingLabel="Resetting…"
        confirmVariant="destructive"
        isPending={isResetting}
        onConfirm={handleReset}
      />
    </>
  );
}
