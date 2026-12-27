import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

/**
 * A choice between three short options that are worth seeing side by side.
 *
 * @example <SegmentedPicker legend="Length" options={LENGTHS} value={length} onChange={setLength} />
 */
export function SegmentedPicker<T extends string>({
  legend,
  help,
  options,
  value,
  onChange,
}: Readonly<{
  legend: string;
  /** A button beside the legend that explains the options. */
  help?: ReactNode;
  options: ReadonlyArray<{ value: T; label: string; hint?: string }>;
  value: T;
  onChange: (value: T) => void;
}>) {
  const legendId = useId();
  return (
    <fieldset aria-labelledby={legendId}>
      <div className="mb-2 flex h-5 items-center gap-1">
        <span id={legendId} className="text-sm font-medium">
          {legend}
        </span>
        {help}
      </div>
      <div className="grid grid-cols-[repeat(3,minmax(min-content,1fr))] gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex min-h-9 flex-col items-center justify-center gap-0.5 rounded-md border px-2 text-center text-sm transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                option.hint && "py-2",
                selected && "border-primary bg-muted hover:bg-muted",
              )}
            >
              <span className="font-medium whitespace-nowrap">
                {option.label}
              </span>
              {option.hint ? (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {option.hint}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
