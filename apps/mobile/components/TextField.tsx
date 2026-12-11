import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Radius, Spacing } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  prefix?: string;
  suffix?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
}

export function TextField({
  label,
  error,
  hint,
  prefix,
  suffix,
  leftIcon,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const { colors, isDark } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: focused ? colors.surface : colors.surfaceMuted,
            borderColor,
          },
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={17}
            color={focused ? colors.primary : colors.textSubtle}
            style={styles.leftIcon}
          />
        ) : null}
        {prefix ? <Text style={[styles.affix, { color: colors.textMuted }]}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          keyboardAppearance={isDark ? "dark" : "light"}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: colors.text }, style]}
          {...rest}
        />
        {suffix ? <Text style={[styles.affix, { color: colors.textMuted }]}>{suffix}</Text> : null}
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: colors.textSubtle }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  inputWrap: {
    minHeight: 46,
    borderWidth: 1.25,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  leftIcon: {
    marginRight: 2,
  },
  affix: {
    fontSize: 15,
    fontWeight: "600",
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.sm,
    fontSize: 15,
  },
  error: {
    fontSize: 12,
    fontWeight: "500",
  },
  hint: {
    fontSize: 12,
  },
});
