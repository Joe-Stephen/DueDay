import { darkColors, lightColors, type AppColors } from "./tokens";

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type SystemColorScheme = "light" | "dark" | null | undefined;

export const THEME_STORAGE_KEY = "dueday_theme_mode";
export const DEFAULT_THEME_MODE: ThemeMode = "system";

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

export function parseThemeMode(raw: string | null | undefined): ThemeMode {
  if (isThemeMode(raw)) {
    return raw;
  }
  return DEFAULT_THEME_MODE;
}

export function resolveTheme(mode: ThemeMode, systemScheme: SystemColorScheme): ResolvedTheme {
  if (mode === "light" || mode === "dark") {
    return mode;
  }
  return systemScheme === "dark" ? "dark" : "light";
}

export function getThemeTokens(resolved: ResolvedTheme): {
  colors: AppColors;
  isDark: boolean;
} {
  const isDark = resolved === "dark";
  return {
    colors: isDark ? darkColors : lightColors,
    isDark,
  };
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const normalized = hex.replace("#", "").trim();
  if (normalized.length !== 6) {
    throw new Error(`Unsupported hex color: ${hex}`);
  }
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function parseColorRgb(color: string, underBackground?: string): readonly [number, number, number] {
  if (color.startsWith("#")) {
    return parseHexRgb(color);
  }
  const match = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (!match) {
    throw new Error(`Unsupported color format: ${color}`);
  }
  const r = Number.parseInt(match[1] ?? "0", 10);
  const g = Number.parseInt(match[2] ?? "0", 10);
  const b = Number.parseInt(match[3] ?? "0", 10);
  const alpha = match[4] !== undefined ? Number.parseFloat(match[4]) : 1;

  if (alpha >= 1 || !underBackground) {
    return [r, g, b];
  }
  const [br, bg, bb] = parseColorRgb(underBackground);
  return [
    Math.round(r * alpha + br * (1 - alpha)),
    Math.round(g * alpha + bg * (1 - alpha)),
    Math.round(b * alpha + bb * (1 - alpha)),
  ];
}

function relativeLuminance([r, g, b]: readonly [number, number, number]): number {
  const linearize = (channel: number): number => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** Computes WCAG 2.1 contrast ratio between foreground and background colors. */
export function getContrastRatio(
  foreground: string,
  background: string,
  underBackground?: string,
): number {
  const bgRgb = parseColorRgb(background, underBackground);
  const fgRgb = parseColorRgb(
    foreground,
    background.startsWith("#") ? background : underBackground,
  );
  const l1 = relativeLuminance(fgRgb);
  const l2 = relativeLuminance(bgRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
