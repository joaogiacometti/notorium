import { Flame } from "lucide-react";
import { DashboardCardHeader } from "@/components/home/dashboard-card-header";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  ReviewActivityPoint,
  ReviewActivityStreak,
} from "@/features/flashcard-review/types";

interface ReviewActivityCardProps {
  heatmap: ReviewActivityPoint[];
  streak: ReviewActivityStreak;
}

type HeatmapCell = ReviewActivityPoint | null;

// Opacity of the --chart-2 hue per intensity level (index 0 is the empty cell).
const levelOpacity = [0, 30, 50, 70, 100];

function getIntensityLevel(count: number): number {
  if (count <= 0) return 0;
  if (count < 4) return 1;
  if (count < 9) return 2;
  if (count < 16) return 3;
  return 4;
}

function cellBackground(level: number): string {
  if (level === 0) {
    return "var(--muted)";
  }
  return `color-mix(in oklab, var(--chart-2) ${levelOpacity[level]}%, transparent)`;
}

const activityDateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatCellLabel(point: ReviewActivityPoint): string {
  const label = activityDateFormat.format(new Date(point.date));
  const noun = point.count === 1 ? "review" : "reviews";
  return `${point.count} ${noun} on ${label}`;
}

function buildWeeks(heatmap: ReviewActivityPoint[]): HeatmapCell[][] {
  if (heatmap.length === 0) {
    return [];
  }
  const firstWeekday = new Date(`${heatmap[0].date}T00:00:00.000Z`).getUTCDay();
  const cells: HeatmapCell[] = [
    ...Array.from<HeatmapCell>({ length: firstWeekday }).fill(null),
    ...heatmap,
  ];
  const weeks: HeatmapCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

function StreakStat({
  label,
  value,
}: Readonly<{ label: string; value: number }>) {
  return (
    <div className="flex items-center gap-1.5">
      <Flame className="size-3.5 text-chart-2" />
      <span className="text-base font-semibold leading-none tabular-nums">
        {value}
      </span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function HeatmapLegend() {
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>Less</span>
      {levelOpacity.map((opacity, level) => (
        <span
          key={opacity}
          className="size-2.5 rounded-[2px]"
          style={{ backgroundColor: cellBackground(level) }}
        />
      ))}
      <span>More</span>
    </div>
  );
}

/**
 * Dashboard card showing a GitHub-style heatmap of the user's flashcard reviews
 * over the trailing year, with their current and longest study streaks. Moved
 * here from the retired flashcards Statistics view so the home page surfaces the
 * single review signal worth keeping at a glance.
 */
export function ReviewActivityCard({
  heatmap,
  streak,
}: Readonly<ReviewActivityCardProps>) {
  const weeks = buildWeeks(heatmap);
  const totalReviews = heatmap.reduce((sum, point) => sum + point.count, 0);

  return (
    <Card className="gap-3 py-4">
      <DashboardCardHeader
        title="Review activity"
        action={
          <div className="flex items-center gap-4">
            <StreakStat label="day streak" value={streak.current} />
            <StreakStat label="longest" value={streak.longest} />
          </div>
        }
      />
      <CardContent className="space-y-2.5">
        {totalReviews === 0 ? (
          <p className="text-sm text-muted-foreground">
            No reviews in the last year. Start reviewing to build a streak.
          </p>
        ) : (
          // Weeks stretch to fill the card; below ~8px per cell it scrolls.
          <div className="overflow-x-auto pb-1">
            <div className="grid auto-cols-[minmax(0.5rem,1fr)] grid-flow-col gap-0.75">
              {weeks.map((week, weekIndex) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: week columns are positional and stable
                  key={weekIndex}
                  className="grid grid-rows-7 gap-0.75"
                >
                  {week.map((cell, dayIndex) =>
                    cell ? (
                      <span
                        key={cell.date}
                        title={formatCellLabel(cell)}
                        className="aspect-square rounded-[2px]"
                        style={{
                          backgroundColor: cellBackground(
                            getIntensityLevel(cell.count),
                          ),
                        }}
                      />
                    ) : (
                      <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: leading pad cells have no date
                        key={`pad-${weekIndex}-${dayIndex}`}
                        className="aspect-square"
                      />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {totalReviews} reviews in the last year
          </p>
          <HeatmapLegend />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Loading placeholder matching {@link ReviewActivityCard}'s reserved shape.
 *
 * @example
 * <ReviewActivityCardSkeleton />
 */
export function ReviewActivityCardSkeleton() {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="flex min-h-5 flex-row items-center gap-2 space-y-0">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="ml-auto h-4 w-32" />
      </CardHeader>
      <CardContent className="space-y-2.5">
        {/* 53 week columns by 7 days keep this ratio; phones scroll at 8px cells. */}
        <div className="pb-1">
          <Skeleton className="aspect-53/7 min-h-18.5 w-full" />
        </div>
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </CardContent>
    </Card>
  );
}
