import { CircleNotchIcon } from "@phosphor-icons/react/ssr";
import { cn } from "@/lib/utils";

/**
 * The app's loading mark. It is decorative, so the control or status around it
 * says what is loading.
 *
 * @example <Spinner className="text-muted-foreground" />
 */
function Spinner({ className }: Readonly<{ className?: string }>) {
  return (
    <CircleNotchIcon
      aria-hidden
      weight="bold"
      className={cn("size-4.5 shrink-0 motion-safe:animate-spin", className)}
    />
  );
}

export { Spinner };
