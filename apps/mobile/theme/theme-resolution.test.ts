import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_MODE,
  getContrastRatio,
  getThemeTokens,
  parseThemeMode,
  resolveTheme,
  type SystemColorScheme,
} from "./theme-resolution";
import { darkColors, lightColors } from "./tokens";

describe("theme resolution logic", () => {
  it("defaults invalid or missing persisted preferences to system", () => {
    expect(DEFAULT_THEME_MODE).toBe("system");
    expect(parseThemeMode(null)).toBe("system");
    expect(parseThemeMode(undefined)).toBe("system");
    expect(parseThemeMode("")).toBe("system");
    expect(parseThemeMode("midnight")).toBe("system");
    expect(parseThemeMode("system")).toBe("system");
    expect(parseThemeMode("light")).toBe("light");
    expect(parseThemeMode("dark")).toBe("dark");
  });

  it("follows OS color scheme live when in system mode", () => {
    const sequence: { os: SystemColorScheme; expected: "light" | "dark" }[] = [
      { os: "light", expected: "light" },
      { os: "dark", expected: "dark" },
      { os: "light", expected: "light" },
      { os: null, expected: "light" },
      { os: undefined, expected: "light" },
    ];

    for (const step of sequence) {
      expect(resolveTheme("system", step.os)).toBe(step.expected);
    }
  });

  it("respects explicit light and dark modes regardless of OS scheme", () => {
    const osSchemes: SystemColorScheme[] = ["light", "dark", null, undefined];
    for (const os of osSchemes) {
      expect(resolveTheme("light", os)).toBe("light");
      expect(resolveTheme("dark", os)).toBe("dark");
    }
  });

  it("maps resolved themes to matching color palettes", () => {
    expect(getThemeTokens("light")).toEqual({ colors: lightColors, isDark: false });
    expect(getThemeTokens("dark")).toEqual({ colors: darkColors, isDark: true });
  });
});

describe("WCAG AA contrast compliance", () => {
  it("meets >= 4.5:1 for light theme text and semantic tokens", () => {
    const pairs: [string, string][] = [
      [lightColors.text, lightColors.background],
      [lightColors.text, lightColors.surface],
      [lightColors.text, lightColors.surfaceMuted],
      [lightColors.textMuted, lightColors.background],
      [lightColors.textMuted, lightColors.surface],
      [lightColors.textMuted, lightColors.surfaceMuted],
      [lightColors.textSubtle, lightColors.background],
      [lightColors.textSubtle, lightColors.surface],
      [lightColors.textSubtle, lightColors.surfaceMuted],
      [lightColors.tabInactive, lightColors.tabBar],
      [lightColors.primary, lightColors.background],
      [lightColors.primary, lightColors.surface],
      [lightColors.primary, lightColors.primarySoft],
      [lightColors.onPrimary, lightColors.primary],
      [lightColors.onSuccess, lightColors.success],
      [lightColors.onWarning, lightColors.warning],
      [lightColors.onDanger, lightColors.danger],
      [lightColors.success, lightColors.surface],
      [lightColors.success, lightColors.successSoft],
      [lightColors.warning, lightColors.surface],
      [lightColors.warning, lightColors.warningSoft],
      [lightColors.danger, lightColors.surface],
      [lightColors.danger, lightColors.dangerSoft],
      [lightColors.info, lightColors.surface],
      [lightColors.info, lightColors.infoSoft],
      [lightColors.purple, lightColors.surface],
      [lightColors.purple, lightColors.purpleSoft],
      [lightColors.heroText, lightColors.heroGradient[0]],
      [lightColors.heroText, lightColors.heroGradient[1]],
      [lightColors.heroText, lightColors.heroGradient[2]],
      [lightColors.heroTextMuted, lightColors.heroGradient[1]],
    ];

    for (const [fg, bg] of pairs) {
      expect(getContrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("meets >= 4.5:1 for dark theme text and semantic tokens", () => {
    const pairs: [string, string, string?][] = [
      [darkColors.text, darkColors.background],
      [darkColors.text, darkColors.surface],
      [darkColors.text, darkColors.surfaceElevated],
      [darkColors.text, darkColors.surfaceMuted],
      [darkColors.textMuted, darkColors.background],
      [darkColors.textMuted, darkColors.surface],
      [darkColors.textMuted, darkColors.surfaceMuted],
      [darkColors.textSubtle, darkColors.background],
      [darkColors.textSubtle, darkColors.surface],
      [darkColors.textSubtle, darkColors.surfaceElevated],
      [darkColors.textSubtle, darkColors.surfaceMuted],
      [darkColors.tabInactive, darkColors.tabBar],
      [darkColors.primary, darkColors.background],
      [darkColors.primary, darkColors.surface],
      [darkColors.primary, darkColors.primarySoft, darkColors.surface],
      [darkColors.onPrimary, darkColors.primary],
      [darkColors.onSuccess, darkColors.success],
      [darkColors.onWarning, darkColors.warning],
      [darkColors.onDanger, darkColors.danger],
      [darkColors.success, darkColors.surface],
      [darkColors.success, darkColors.successSoft, darkColors.surface],
      [darkColors.warning, darkColors.surface],
      [darkColors.warning, darkColors.warningSoft, darkColors.surface],
      [darkColors.danger, darkColors.surface],
      [darkColors.danger, darkColors.dangerSoft, darkColors.surface],
      [darkColors.info, darkColors.surface],
      [darkColors.info, darkColors.infoSoft, darkColors.surface],
      [darkColors.purple, darkColors.surface],
      [darkColors.purple, darkColors.purpleSoft, darkColors.surface],
      [darkColors.heroText, darkColors.heroGradient[0]],
      [darkColors.heroText, darkColors.heroGradient[1]],
      [darkColors.heroText, darkColors.heroGradient[2]],
      [darkColors.heroTextMuted, darkColors.heroGradient[1]],
    ];

    for (const [fg, bg, under] of pairs) {
      expect(getContrastRatio(fg, bg, under)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

