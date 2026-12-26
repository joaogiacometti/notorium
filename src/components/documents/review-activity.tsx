"use client";

import { ChartBarIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ReviewDay } from "@/features/flashcard-review/activity";
import { cn } from "@/lib/utils";

const weekday = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function total(days: readonly ReviewDay[]) {
  return days.reduce((sum, day) => sum + day.reviews, 0);
}

function reviewLabel(count: number) {
  return `${count} ${count === 1 ? "review" : "reviews"}`;
}

/** Each date is already a local calendar label. Never shift it to the device's time zone. */
export function ReviewActivity({
  days,
}: Readonly<{ days: readonly ReviewDay[] }>) {
  // Returning from review can refresh an initially empty history in place.
  const [range, setRange] = useState<"days" | "weeks" | null>(null);
  const weekly = range ? range === "weeks" : !total(days.slice(-7));
  const [detail, setDetail] = useState<string | null>(null);
  if (!total(days)) return null;
  const period = weekly ? days : days.slice(-7);
  const active = period.filter((day) => day.reviews > 0).length;
  const span = weekly ? 7 : 1;
  const bars = [];
  for (let start = 0; start < period.length; start += span) {
    const group = period.slice(start, start + span);
    const from = shortDate.format(new Date(group[0].date));
    const to = shortDate.format(new Date(group[group.length - 1].date));
    const reviews = total(group);
    bars.push({
      label: weekly
        ? from
        : start === period.length - 1
          ? "Today"
          : weekday.format(new Date(group[0].date)),
      description: `${weekly ? `${from} – ${to}` : from}, ${reviewLabel(reviews)}`,
      reviews,
    });
  }
  const peak = Math.max(1, ...bars.map((bar) => bar.reviews));

  return (
    <section
      aria-label="Flashcard activity"
      className="grid items-center gap-4 rounded-lg border bg-card p-4 @2xl:grid-cols-[auto_1fr] @2xl:gap-8 @2xl:px-6"
    >
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 font-bold">
          <ChartBarIcon aria-hidden className="size-5 text-primary" />
          Flashcard activity
        </h2>
        <p role="status" className="text-sm text-muted-foreground">
          {active ? (
            <>
              <strong className="text-foreground">
                {reviewLabel(total(period))}
              </strong>{" "}
              over {active} {active === 1 ? "day" : "days"}
            </>
          ) : (
            "No reviews in the last 7 days."
          )}
        </p>
        <fieldset aria-label="Activity range" className="flex gap-1">
          {[false, true].map((fourWeeks) => (
            <Button
              key={String(fourWeeks)}
              size="sm"
              variant={weekly === fourWeeks ? "secondary" : "ghost"}
              aria-pressed={weekly === fourWeeks}
              onClick={() => {
                setDetail(null);
                setRange(fourWeeks ? "weeks" : "days");
              }}
            >
              {fourWeeks ? "4 weeks" : "7 days"}
            </Button>
          ))}
        </fieldset>
      </div>
      <TooltipProvider delayDuration={120}>
        <ol
          className="flex items-end text-center text-xs tabular-nums"
          aria-label={weekly ? "Reviews by week" : "Reviews by day"}
        >
          {bars.map(({ label, description, reviews }) => (
            <li key={description} className="min-w-0 flex-1">
              <Tooltip
                open={detail === description}
                onOpenChange={(open) => {
                  if (open || detail === description)
                    setDetail(open ? description : null);
                }}
              >
                <TooltipTrigger
                  aria-label={description}
                  className="group w-full rounded-md py-1.5 outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring data-[state=instant-open]:bg-primary/10 motion-safe:transition-colors"
                  onPointerEnter={(event) => {
                    // Move between adjacent bars without waiting for the old tooltip to close.
                    if (detail && event.pointerType !== "touch")
                      setDetail(description);
                  }}
                  onClick={(event) => {
                    // Radix normally dismisses on click. A tap should reveal the dates too.
                    event.preventDefault();
                    setDetail(description);
                  }}
                >
                  <span
                    aria-hidden
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span
                      className={cn(
                        "font-semibold group-hover:text-primary",
                        !reviews && "text-muted-foreground",
                      )}
                    >
                      {reviews}
                    </span>
                    <span className="flex h-12 w-full items-end justify-center">
                      <span
                        className={cn(
                          "w-1/2 max-w-10 rounded-t-md",
                          reviews
                            ? "min-h-1 bg-primary motion-safe:animate-in motion-safe:fade-in"
                            : "h-0.5 bg-border group-hover:bg-primary/50",
                        )}
                        style={
                          reviews
                            ? { height: `${(reviews / peak) * 100}%` }
                            : undefined
                        }
                      />
                    </span>
                    <span className="text-muted-foreground group-hover:text-foreground">
                      {label}
                    </span>
                  </span>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  sideOffset={8}
                  collisionPadding={8}
                >
                  {description}
                </TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ol>
      </TooltipProvider>
    </section>
  );
}
