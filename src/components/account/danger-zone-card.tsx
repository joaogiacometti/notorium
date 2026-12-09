"use client";

import { useState } from "react";
import { DeleteAccountDialog } from "@/components/account/delete-account-dialog";
import { SettingsRow } from "@/components/account/settings-section";
import { Button } from "@/components/ui/button";

/**
 * Account deletion row. Opens the confirmation dialog before the destructive
 * action runs.
 *
 * @example
 * <DangerZoneCard />
 */
export function DangerZoneCard() {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  return (
    <>
      <SettingsRow
        title="Delete account"
        description="Permanently removes your folders, notes, flashcards, and review history."
        keywords="remove danger erase"
        control={
          <Button
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteDialogOpen(true)}
          >
            Delete account
          </Button>
        }
      />
      <DeleteAccountDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
      />
    </>
  );
}
