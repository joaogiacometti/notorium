"use client";

import { useTheme } from "next-themes";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteAccount } from "@/app/actions/account";
import { PasswordField } from "@/components/auth/password-field";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { isNextRedirectError } from "@/lib/navigation/is-next-redirect-error";
import { forgetReadingFiles } from "@/lib/read-api/reading-file";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { clearStoredTheme } from "@/lib/theme";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteAccountDialog({
  open,
  onOpenChange,
}: Readonly<DeleteAccountDialogProps>) {
  const { setTheme } = useTheme();
  const [isPending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    // Closing mid-request would hide the result of an irreversible action.
    if (!nextOpen && isPending) {
      return;
    }
    if (!nextOpen) {
      setPassword("");
      setPasswordError(null);
    }
    onOpenChange(nextOpen);
  }

  function handleDelete() {
    startTransition(async () => {
      try {
        const result = await deleteAccount({ password });
        const message = resolveActionErrorMessage(result);
        if (result.errorCode === "account.invalidPassword") {
          setPasswordError(message);
        } else {
          toast.error(message);
        }
      } catch (error) {
        if (isNextRedirectError(error)) {
          setTheme("system");
          clearStoredTheme();
          void forgetReadingFiles();
          return;
        }
        // A firewall refusal or network failure can reject before the action runs.
        toast.error("Request failed. Wait a minute and try again.");
      }
    });
  }

  return (
    <ActionConfirmationDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Delete account"
      description="Are you sure you want to delete your account? This action cannot be undone."
      details={
        <PasswordField
          id="delete-account-password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setPasswordError(null);
          }}
          invalid={passwordError !== null}
          error={{ message: passwordError ?? undefined }}
        />
      }
      confirmLabel="Delete account"
      confirmVariant="destructive"
      confirmDisabled={password.length === 0}
      isPending={isPending}
      onConfirm={handleDelete}
    />
  );
}
