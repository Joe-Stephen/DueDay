import type { LoanType } from "@due-day/shared";
import type { Ionicons } from "@expo/vector-icons";
import type { AppColors } from "@/theme/tokens";

export type IoniconName = keyof typeof Ionicons.glyphMap;

interface LoanTypeMeta {
  label: string;
  shortLabel: string;
  icon: IoniconName;
  getPalette: (colors: AppColors) => { bg: string; fg: string };
}

const LOAN_TYPE_META: Record<LoanType, LoanTypeMeta> = {
  HOME: {
    label: "Home Loan",
    shortLabel: "Home",
    icon: "home",
    getPalette: (c) => ({ bg: c.primarySoft, fg: c.primary }),
  },
  PERSONAL: {
    label: "Personal Loan",
    shortLabel: "Personal",
    icon: "person",
    getPalette: (c) => ({ bg: c.infoSoft, fg: c.info }),
  },
  VEHICLE: {
    label: "Vehicle Loan",
    shortLabel: "Vehicle",
    icon: "car-sport",
    getPalette: (c) => ({ bg: c.warningSoft, fg: c.warning }),
  },
  EDUCATION: {
    label: "Education Loan",
    shortLabel: "Education",
    icon: "school",
    getPalette: (c) => ({ bg: c.purpleSoft, fg: c.purple }),
  },
  CREDIT_CARD: {
    label: "Credit Card EMI",
    shortLabel: "Credit Card",
    icon: "card",
    getPalette: (c) => ({ bg: c.dangerSoft, fg: c.danger }),
  },
  BNPL: {
    label: "Buy Now Pay Later",
    shortLabel: "BNPL",
    icon: "flash",
    getPalette: (c) => ({ bg: c.successSoft, fg: c.success }),
  },
  OTHER: {
    label: "Other Loan",
    shortLabel: "Other",
    icon: "layers",
    getPalette: (c) => ({ bg: c.surfaceMuted, fg: c.textMuted }),
  },
};

export function getLoanTypeMeta(loanType: LoanType): LoanTypeMeta {
  return LOAN_TYPE_META[loanType];
}

export function getProviderInitials(provider: string): string {
  const words = provider.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return (words[0] ?? "?").slice(0, 2).toUpperCase();
  return `${(words[0] ?? "")[0] ?? ""}${(words[1] ?? "")[0] ?? ""}`.toUpperCase();
}
