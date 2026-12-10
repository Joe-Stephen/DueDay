import { formatInr } from "@due-day/shared";

export function formatAmountInr(paise: number, showDecimals = false): string {
  return formatInr(paise, { showDecimals });
}

export function parseRupeesToPaise(raw: string): number | null {
  const trimmed = raw.trim().replaceAll(",", "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (!wholePart) {
    return null;
  }

  const rupees = Number.parseInt(wholePart, 10);
  const paiseFraction = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  const total = rupees * 100 + paiseFraction;

  return Number.isSafeInteger(total) ? total : null;
}

export function parsePercentToBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (!wholePart) {
    return null;
  }

  const whole = Number.parseInt(wholePart, 10);
  const frac = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  const bps = whole * 100 + frac;

  return bps >= 0 && bps <= 100_000 ? bps : null;
}

export function paiseToRupeeInput(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function bpsToPercentInput(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const rem = bps % 100;
  if (rem === 0) {
    return String(whole);
  }
  const remTrimmed = String(rem).padStart(2, "0").replace(/0+$/, "");
  return `${whole}.${remTrimmed}`;
}

export function getTodayCalendarDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYesterdayCalendarDate(): string {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const y = prev.getFullYear();
  const m = String(prev.getMonth() + 1).padStart(2, "0");
  const d = String(prev.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayCalendarDate().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number.parseInt(yearStr ?? "2026", 10);
  const monthIndex = Number.parseInt(monthStr ?? "1", 10) - 1;
  const shifted = new Date(year, monthIndex + deltaMonths, 1);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function parseCalendarParts(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1] ?? "", 10);
  const month = Number.parseInt(match[2] ?? "", 10) - 1;
  const day = Number.parseInt(match[3] ?? "", 10);
  return new Date(year, month, day);
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number.parseInt(yearStr ?? "2026", 10);
  const monthIndex = Number.parseInt(monthStr ?? "1", 10) - 1;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    monthIndex < 0 ||
    monthIndex > 11
  ) {
    return monthKey;
  }
  return new Date(year, monthIndex, 1).toLocaleDateString("en-IN", {
    month: short ? "short" : "long",
    year: "numeric",
  });
}

export function formatShortMonthName(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number.parseInt(yearStr ?? "2026", 10);
  const monthIndex = Number.parseInt(monthStr ?? "1", 10) - 1;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    monthIndex < 0 ||
    monthIndex > 11
  ) {
    return monthKey.slice(5);
  }
  return new Date(year, monthIndex, 1).toLocaleDateString("en-IN", { month: "short" });
}

export function formatCalendarDate(isoDate: string, includeYear = true): string {
  const date = parseCalendarParts(isoDate);
  if (!date) return isoDate;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
  });
}

export function formatRelativeDue(
  dueIso: string,
  asOfIso: string,
): {
  label: string;
  tone: "danger" | "warning" | "primary" | "neutral";
} {
  const due = parseCalendarParts(dueIso);
  const asOf = parseCalendarParts(asOfIso);
  if (!due || !asOf) {
    return { label: dueIso, tone: "neutral" };
  }

  const utcDue = Date.UTC(due.getFullYear(), due.getMonth(), due.getDate());
  const utcAsOf = Date.UTC(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  const diffDays = Math.round((utcDue - utcAsOf) / 86_400_000);

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      label: `${overdueDays}d overdue`,
      tone: "danger",
    };
  }
  if (diffDays === 0) {
    return { label: "Due today", tone: "warning" };
  }
  if (diffDays === 1) {
    return { label: "Due tomorrow", tone: "warning" };
  }
  if (diffDays <= 5) {
    return { label: `In ${diffDays} days`, tone: "primary" };
  }
  return { label: formatCalendarDate(dueIso, false), tone: "neutral" };
}
