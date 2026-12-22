import { toast } from "sonner";

/**
 * Confirms an action with a toast that offers Undo once, and returns the
 * toast's id so a failed save can take the offer back.
 *
 * @example
 * showUndoToast("Card archived", () => unarchive(card));
 */
export function showUndoToast(message: string, undo: () => void) {
  let undone = false;
  return toast(message, {
    action: {
      label: "Undo",
      onClick: () => {
        if (undone) return;
        undone = true;
        undo();
      },
    },
  });
}
