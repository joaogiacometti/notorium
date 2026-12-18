"use client";

import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";

interface FormDialogFooterProps {
  pending: boolean;
  idleLabel: string;
  /** Id of the form to submit, when the footer sits outside it. */
  form?: string;
  /** Blocks submitting while there is nothing to submit. */
  disabled?: boolean;
}

/**
 * The footer every form dialog ends with: Cancel, then the submit action.
 *
 * @example
 * <FormDialogFooter pending={isSubmitting} idleLabel="Save title" />
 */
export function FormDialogFooter({
  pending,
  idleLabel,
  form,
  disabled = false,
}: Readonly<FormDialogFooterProps>) {
  useBeforeUnload(pending);
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline" disabled={pending}>
          Cancel
        </Button>
      </DialogClose>
      <Button
        type="submit"
        form={form}
        disabled={pending || disabled}
        aria-busy={pending || undefined}
      >
        <AsyncButtonContent pending={pending} idleLabel={idleLabel} />
      </Button>
    </DialogFooter>
  );
}
