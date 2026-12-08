import { parseCalendarDate } from "@emi-tracker/shared";
import { addDays, addMonths, format, getMonth, getYear } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export function toUtcDate(isoDate: string): Date {
  parseCalendarDate(isoDate);
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function formatUtcDate(date: Date): string {
  return formatInTimeZone(date, "UTC", "yyyy-MM-dd");
}

export function getTodayInTimezone(now: Date, timeZone: string): string {
  return formatInTimeZone(now, timeZone, "yyyy-MM-dd");
}

export function getMonthStartInTimezone(now: Date, timeZone: string): string {
  return `${formatInTimeZone(now, timeZone, "yyyy-MM")}-01`;
}

export function getHourInTimezone(now: Date, timeZone: string): number {
  return Number(formatInTimeZone(now, timeZone, "H"));
}

export function getDayOfMonthInTimezone(now: Date, timeZone: string): number {
  return Number(formatInTimeZone(now, timeZone, "d"));
}

export function addCalendarDays(isoDate: string, days: number): string {
  const parsed = parseCalendarDate(isoDate);
  return format(addDays(parsed, days), "yyyy-MM-dd");
}

export function addCalendarMonthsFirstDay(isoDate: string, months: number): string {
  const parsed = parseCalendarDate(isoDate);
  const anchor = new Date(getYear(parsed), getMonth(parsed), 1);
  return format(addMonths(anchor, months), "yyyy-MM-01");
}
