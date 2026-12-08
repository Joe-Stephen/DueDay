export interface AppColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabInactive: string;
}

export const lightColors: AppColors = {
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  text: "#0F172A",
  textMuted: "#475569",
  border: "#E2E8F0",
  primary: "#0F766E",
  primaryText: "#FFFFFF",
  primarySoft: "#CCFBF1",
  success: "#15803D",
  successSoft: "#DCFCE7",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  danger: "#B91C1C",
  dangerSoft: "#FEE2E2",
  tabInactive: "#64748B",
};

export const darkColors: AppColors = {
  background: "#0B1120",
  surface: "#111827",
  surfaceMuted: "#1E293B",
  text: "#F8FAFC",
  textMuted: "#94A3B8",
  border: "#334155",
  primary: "#14B8A6",
  primaryText: "#042F2E",
  primarySoft: "#134E4A",
  success: "#4ADE80",
  successSoft: "#14532D",
  warning: "#FBBF24",
  warningSoft: "#451A03",
  danger: "#F87171",
  dangerSoft: "#450A0A",
  tabInactive: "#94A3B8",
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;
