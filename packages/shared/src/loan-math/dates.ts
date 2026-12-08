import {
  addMonths,
  format,
  getDate,
  getDaysInMonth,
  getMonth,
  getYear,
  isValid,
  parseISO,
} from "date-fns";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface CalendarYearMonth {
  year: number;
  monthIndex: number; // 0-11
}

export function parseCalendarDate(dateStr: string): Date {
  if (!ISO_DATE_RE.test(dateStr)) {
    throw new RangeError(`Invalid calendar date "${dateStr}". Expected YYYY-MM-DD.`);
  }

  const parsed = parseISO(dateStr);
  if (!isValid(parsed) || format(parsed, "yyyy-MM-dd") !== dateStr) {
    throw new RangeError(`Non-existent calendar date "${dateStr}".`);
  }

  return parsed;
}

export function resolveDueDateForMonth(year: number, monthIndex: number, dueDay: number): string {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    monthIndex < 0 ||
    monthIndex > 11
  ) {
    throw new RangeError(`Invalid year/monthIndex: ${year}/${monthIndex}`);
  }
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new RangeError(`dueDay must be an integer between 1 and 31, got ${dueDay}`);
  }

  const monthAnchor = new Date(year, monthIndex, 1);
  const clampedDay = Math.min(dueDay, getDaysInMonth(monthAnchor));
  return format(new Date(year, monthIndex, clampedDay), "yyyy-MM-dd");
}

export function resolveFirstDueYearMonth(startDateStr: string, dueDay: number): CalendarYearMonth {
  const start = parseCalendarDate(startDateStr);
  const year = getYear(start);
  const monthIndex = getMonth(start);
  const startDay = getDate(start);

  const clampedInStartMonth = Math.min(dueDay, getDaysInMonth(new Date(year, monthIndex, 1)));
  if (clampedInStartMonth >= startDay) {
    return { year, monthIndex };
  }

  const nextMonth = addMonths(new Date(year, monthIndex, 1), 1);
  return {
    year: getYear(nextMonth),
    monthIndex: getMonth(nextMonth),
  };
}

export function generateDueDates(startDateStr: string, dueDay: number, count: number): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`count must be a positive integer, got ${count}`);
  }

  const firstMonth = resolveFirstDueYearMonth(startDateStr, dueDay);
  const firstAnchor = new Date(firstMonth.year, firstMonth.monthIndex, 1);
  const dates: string[] = [];

  for (let offset = 0; offset < count; offset += 1) {
    const targetMonth = addMonths(firstAnchor, offset);
    dates.push(resolveDueDateForMonth(getYear(targetMonth), getMonth(targetMonth), dueDay));
  }

  return dates;
}
