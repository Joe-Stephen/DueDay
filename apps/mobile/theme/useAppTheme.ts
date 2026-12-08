import { useColorScheme } from "react-native";
import { darkColors, lightColors, type AppColors } from "@/theme/tokens";

export function useAppTheme(): { colors: AppColors; isDark: boolean } {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  return {
    colors: isDark ? darkColors : lightColors,
    isDark,
  };
}
