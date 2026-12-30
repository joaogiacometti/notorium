/**
 * Local hour when a new study day begins, matching Anki's default so late-night
 * sessions stay on the previous study day instead of dumping tomorrow's queue
 * at midnight.
 */
export const STUDY_DAY_START_HOUR = 4;

export interface StudyDayBounds {
  /** Study-day calendar label (`YYYY-MM-DD`) in the account's time zone. */
  day: string;
  /** Exact UTC instant when the current study day began (`04:00` local). */
  start: Date;
  /** Exact UTC instant when the next study day begins (`04:00` local). */
  end: Date;
}

const formattersByTimeZone = new Map<string, Intl.DateTimeFormat>();

function getZonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formattersByTimeZone.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formattersByTimeZone.set(timeZone, formatter);
  }
  return formatter;
}

function getZonedParts(date: Date, timeZone: string) {
  const values: Record<string, number> = {};
  for (const part of getZonedFormatter(timeZone).formatToParts(date)) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 0,
    day: values.day ?? 0,
    hour: values.hour === 24 ? 0 : (values.hour ?? 0),
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

// Convert a local wall-clock hour on `utcDate` in `timeZone` to its UTC
// instant. Two refinement passes handle DST transitions accurately.
function zonedHourToUtc(utcDate: Date, hour: number, timeZone: string): Date {
  const targetUtc = Date.UTC(
    utcDate.getUTCFullYear(),
    utcDate.getUTCMonth(),
    utcDate.getUTCDate(),
    hour,
    0,
    0,
    0,
  );
  let instant = targetUtc;

  for (let pass = 0; pass < 2; pass++) {
    const actual = getZonedParts(new Date(instant), timeZone);
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    const diff = actualAsUtc - targetUtc;
    if (diff === 0) break;
    instant -= diff;
  }

  return new Date(instant);
}

function studyDayUtcDate(now: Date, timeZone: string): Date {
  const { year, month, day, hour } = getZonedParts(now, timeZone);
  return new Date(
    Date.UTC(year, month - 1, day + (hour < STUDY_DAY_START_HOUR ? -1 : 0)),
  );
}

/**
 * The local study day (`YYYY-MM-DD`) containing `now` in `timeZone`, where
 * each study day begins at 04:00 local time.
 *
 * @example studyDay(new Date("2026-03-09T06:30:00.000Z"), "America/Sao_Paulo"); // "2026-03-08"
 */
export function studyDay(now: Date, timeZone: string): string {
  return studyDayUtcDate(now, timeZone).toISOString().slice(0, 10);
}

/**
 * The study day label and exact UTC `[start, end)` bounds for `now` in
 * `timeZone`, rolling over at 04:00 local time.
 *
 * @example const { day, start, end } = getStudyDayBounds(new Date(), "America/Sao_Paulo");
 */
export function getStudyDayBounds(now: Date, timeZone: string): StudyDayBounds {
  const startDate = studyDayUtcDate(now, timeZone);
  const nextDate = new Date(
    Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate() + 1,
    ),
  );

  return {
    day: startDate.toISOString().slice(0, 10),
    start: zonedHourToUtc(startDate, STUDY_DAY_START_HOUR, timeZone),
    end: zonedHourToUtc(nextDate, STUDY_DAY_START_HOUR, timeZone),
  };
}
