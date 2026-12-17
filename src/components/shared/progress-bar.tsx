import { cn } from "@/lib/utils";

interface ProgressBarProps {
  /** Filled share, from 0 to 1; values outside are clamped. */
  value: number;
  /** Omit if nearby text already states this progress. */
  label?: string;
  /** Fill color class; the theme primary by default. */
  fillClassName?: string;
  className?: string;
}

/**
 * A thin track, decorative unless it has an accessible label.
 *
 * @example <ProgressBar value={3 / 10} className="flex-1" />
 */
export function ProgressBar({
  value,
  label,
  fillClassName = "bg-primary",
  className,
}: Readonly<ProgressBarProps>) {
  const percent = Math.min(100, Math.max(0, value * 100));
  return (
    <div
      className={cn("h-2.5 overflow-hidden rounded-full bg-border", className)}
    >
      {label && (
        <progress
          aria-label={label}
          className="sr-only"
          max={100}
          value={Math.round(percent)}
        />
      )}
      <div
        aria-hidden
        className={cn(
          "h-full rounded-full motion-safe:transition-[width] motion-safe:duration-200",
          fillClassName,
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

interface IndeterminateProgressBarProps {
  /** Screen-reader status text describing the background work. */
  label: string;
  className?: string;
}

/**
 * Slim indeterminate bar for background uploads and file reads when exact
 * progress is unknown. Reduced-motion users see a calm static tint.
 *
 * @example <IndeterminateProgressBar label="Uploading image" />
 */
export function IndeterminateProgressBar({
  label,
  className,
}: Readonly<IndeterminateProgressBarProps>) {
  return (
    <div
      role="status"
      className={cn("h-1 overflow-hidden rounded-full bg-border/70", className)}
    >
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="indeterminate-bar h-full w-full rounded-full bg-primary/80 opacity-45 motion-safe:opacity-100"
      />
    </div>
  );
}
