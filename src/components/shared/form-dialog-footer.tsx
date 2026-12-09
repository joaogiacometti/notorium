import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";

interface FormDialogFooterProps {
  pending: boolean;
  idleLabel: string;
  pendingLabel: string;
  /** Id of the form to submit, when the footer sits outside it. */
  form?: string;
  /** Blocks submitting while there is nothing to submit. */
  disabled?: boolean;
}

/**
 * The footer every form dialog ends with: Cancel, then the submit action.
 *
 * @example
 * <FormDialogFooter pending={isSubmitting} idleLabel="Save title" pendingLabel="Saving…" />
 */
export function FormDialogFooter({
  pending,
  idleLabel,
  pendingLabel,
  form,
  disabled = false,
}: Readonly<FormDialogFooterProps>) {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline" disabled={pending}>
          Cancel
        </Button>
      </DialogClose>
      <Button type="submit" form={form} disabled={pending || disabled}>
        <AsyncButtonContent
          pending={pending}
          idleLabel={idleLabel}
          pendingLabel={pendingLabel}
        />
      </Button>
    </DialogFooter>
  );
}
