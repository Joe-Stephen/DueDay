import type { TextStyle, ViewStyle } from "react-native";

export interface AppColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  borderSubtle: string;
  primary: string;
  primaryDark: string;
  onPrimary: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  heroGradient: readonly [string, string, string];
  heroText: string;
  heroTextMuted: string;
  heroSurface: string;
  heroBorder: string;
  success: string;
  onSuccess: string;
  successSoft: string;
  warning: string;
  onWarning: string;
  warningSoft: string;
  danger: string;
  onDanger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  purple: string;
  purpleSoft: string;
  tabBar: string;
  tabInactive: string;
  chartPalette: readonly string[];
}

export const lightColors: AppColors = {
  background: "#F4F7FA",
  surface: "#FFFFFF",
  surfaceElevated: "#FFFFFF",
  surfaceMuted: "#EBF0F5",
  text: "#0F172A",
  textMuted: "#475569",
  textSubtle: "#526073",
  border: "#E2E8F0",
  borderSubtle: "#F1F5F9",
  primary: "#0F766E",
  primaryDark: "#115E59",
  onPrimary: "#FFFFFF",
  primarySoft: "#CCFBF1",
  accent: "#1D4ED8",
  accentSoft: "#DBEAFE",
  heroGradient: ["#115E59", "#0F766E", "#0F4C5C"],
  heroText: "#FFFFFF",
  heroTextMuted: "rgba(255, 255, 255, 0.92)",
  heroSurface: "rgba(255, 255, 255, 0.14)",
  heroBorder: "rgba(255, 255, 255, 0.22)",
  success: "#15803D",
  onSuccess: "#FFFFFF",
  successSoft: "#DCFCE7",
  warning: "#B45309",
  onWarning: "#FFFFFF",
  warningSoft: "#FEF3C7",
  danger: "#C81E1E",
  onDanger: "#FFFFFF",
  dangerSoft: "#FEE2E2",
  info: "#1D4ED8",
  infoSoft: "#DBEAFE",
  purple: "#7C3AED",
  purpleSoft: "#EDE9FE",
  tabBar: "#FFFFFF",
  tabInactive: "#526073",
  chartPalette: [
    "#0F766E",
    "#1D4ED8",
    "#B45309",
    "#C81E1E",
    "#7C3AED",
    "#15803D",
    "#BE185D",
    "#475569",
  ],
};

export const darkColors: AppColors = {
  background: "#090E1A",
  surface: "#111827",
  surfaceElevated: "#182235",
  surfaceMuted: "#1E293B",
  text: "#F8FAFC",
  textMuted: "#94A3B8",
  textSubtle: "#8D9CB0",
  border: "#263248",
  borderSubtle: "#1B2538",
  primary: "#2DD4BF",
  primaryDark: "#14B8A6",
  onPrimary: "#042F2E",
  primarySoft: "rgba(45, 212, 191, 0.16)",
  accent: "#60A5FA",
  accentSoft: "rgba(96, 165, 250, 0.16)",
  heroGradient: ["#115E59", "#0F766E", "#0D3B49"],
  heroText: "#F8FAFC",
  heroTextMuted: "rgba(248, 250, 252, 0.92)",
  heroSurface: "rgba(255, 255, 255, 0.11)",
  heroBorder: "rgba(255, 255, 255, 0.18)",
  success: "#4ADE80",
  onSuccess: "#052E16",
  successSoft: "rgba(74, 222, 128, 0.16)",
  warning: "#FBBF24",
  onWarning: "#090E1A",
  warningSoft: "rgba(251, 191, 36, 0.16)",
  danger: "#F87171",
  onDanger: "#090E1A",
  dangerSoft: "rgba(248, 113, 113, 0.16)",
  info: "#60A5FA",
  infoSoft: "rgba(96, 165, 250, 0.16)",
  purple: "#A78BFA",
  purpleSoft: "rgba(167, 139, 250, 0.16)",
  tabBar: "#111827",
  tabInactive: "#94A3B8",
  chartPalette: [
    "#2DD4BF",
    "#60A5FA",
    "#FBBF24",
    "#F87171",
    "#A78BFA",
    "#34D399",
    "#F472B6",
    "#94A3B8",
  ],
};

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const TabBarTokens = {
  baseHeight: 56,
  paddingTop: Spacing.xxs,
  itemPaddingVertical: 0,
  itemPaddingHorizontal: Spacing.xs,
  iconSize: 20,
  iconPillWidth: 48,
  iconPillHeight: 28,
  iconLabelGap: Spacing.xxs,
} as const;

export const Typography = {
  tabular: {
    fontVariant: ["tabular-nums"],
  } satisfies TextStyle,
  pageTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
  } satisfies TextStyle,
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.2,
  } satisfies TextStyle,
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
  } satisfies TextStyle,
  bodySmall: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400",
  } satisfies TextStyle,
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
  } satisfies TextStyle,
  label: {
    fontSize: 13,
    fontWeight: "600",
  } satisfies TextStyle,
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  } satisfies TextStyle,
  tabLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
  } satisfies TextStyle,
} as const;

export function getCardShadow(isDark: boolean): ViewStyle {
  if (isDark) {
    return {};
  }
  return {
    shadowColor: lightColors.text,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  };
}

export function getHeroShadow(isDark: boolean): ViewStyle {
  if (isDark) {
    return {};
  }
  return {
    shadowColor: lightColors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  };
}
