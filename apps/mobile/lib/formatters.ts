import { formatInr } from "@emi-tracker/shared";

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
