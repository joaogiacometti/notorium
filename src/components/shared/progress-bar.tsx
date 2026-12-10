import { cn } from "@/lib/utils";

interface ProgressBarProps {
  /** Filled share, from 0 to 1; values outside are clamped. */
  value: number;
  /** Fill color class; the theme primary by default. */
  fillClassName?: string;
  className?: string;
}

/**
 * A thin decorative progress track. It is hidden from assistive tech, so
 * pair it with text that states the same progress.
 *
 * @example <ProgressBar value={3 / 10} className="flex-1" />
 */
export function ProgressBar({
  value,
  fillClassName = "bg-primary",
  className,
}: Readonly<ProgressBarProps>) {
  const percent = Math.min(100, Math.max(0, value * 100));
  return (
    <div
      aria-hidden
      className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", fillClassName)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
