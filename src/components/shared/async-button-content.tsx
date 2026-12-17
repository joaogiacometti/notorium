import { Check, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

interface AsyncButtonContentProps {
  pending: boolean;
  idleLabel: string;
  idleIcon?: ReactNode;
  saved?: boolean;
  savedLabel?: string;
}

/**
 * Keeps the button's action label visible alongside a leading spinner while
 * pending (replacing any leading icon) and optionally shows a confirmed state.
 *
 * @example
 * <Button disabled={isPending} aria-busy={isPending || undefined}>
 *   <AsyncButtonContent pending={isPending} idleLabel="Save" />
 * </Button>
 */
export function AsyncButtonContent({
  pending,
  idleLabel,
  idleIcon,
  saved = false,
  savedLabel = "Saved",
}: Readonly<AsyncButtonContentProps>) {
  const icon = pending ? (
    <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
  ) : saved ? (
    <Check aria-hidden="true" className="size-4" />
  ) : (
    idleIcon
  );

  const label = !pending && saved ? savedLabel : idleLabel;

  return (
    <>
      {icon}
      {label}
    </>
  );
}
