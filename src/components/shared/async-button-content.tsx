import { CheckIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";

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
    <Spinner className="size-4" />
  ) : saved ? (
    <CheckIcon weight="bold" aria-hidden="true" className="size-4" />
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
