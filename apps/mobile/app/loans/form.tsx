import { calculateEmi, createLoanBodySchema, loanTypeSchema, type LoanType } from "@due-day/shared";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { z } from "zod";
import { ApiClientError } from "@/api/client";
import { useCreateLoanMutation, useLoanDetailQuery, useUpdateLoanMutation } from "@/api/hooks";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { LoadingState } from "@/components/StateViews";
import { TextField } from "@/components/TextField";
import {
  bpsToPercentInput,
  formatAmountInr,
  getTodayCalendarDate,
  paiseToRupeeInput,
  parsePercentToBps,
  parseRupeesToPaise,
} from "@/lib/formatters";
import { getLoanTypeMeta } from "@/lib/loan-ui";
import { Radius, Spacing, Typography } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

const LOAN_TYPES: LoanType[] = [
  "HOME",
  "PERSONAL",
  "VEHICLE",
  "EDUCATION",
  "CREDIT_CARD",
  "BNPL",
  "OTHER",
];

const loanFormUiSchema = z
  .strictObject({
    provider: z.string().trim().min(1, "Provider is required").max(120),
    loanType: loanTypeSchema,
    principalRupees: z.string().refine((v) => {
      const p = parseRupeesToPaise(v);
      return p !== null && p > 0;
    }, "Enter a valid positive principal"),
    interestPercent: z
      .string()
      .refine((v) => parsePercentToBps(v) !== null, "Enter a valid interest rate % (0–1000)"),
    tenureMonths: z.string().refine((v) => {
      const n = Number.parseInt(v, 10);
      return /^\d+$/.test(v.trim()) && n >= 1 && n <= 600;
    }, "Tenure must be 1–600 months"),
    overrideEmi: z.boolean(),
    emiOverrideRupees: z.string(),
    startDate: createLoanBodySchema.shape.startDate,
    dueDay: z.string().refine((v) => {
      const n = Number.parseInt(v, 10);
      return /^\d+$/.test(v.trim()) && n >= 1 && n <= 31;
    }, "Due day must be 1–31"),
    autopayEnabled: z.boolean(),
    notes: z.string().max(500),
  })
  .superRefine((data, ctx) => {
    if (data.overrideEmi) {
      const p = parseRupeesToPaise(data.emiOverrideRupees);
      if (p === null || p <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["emiOverrideRupees"],
          message: "Enter a valid positive EMI override",
        });
      }
    }
  });

type LoanFormValues = z.infer<typeof loanFormUiSchema>;

export default function LoanFormScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { loanId } = useLocalSearchParams<{ loanId?: string }>();
  const isEditing = Boolean(loanId);

  const detailQuery = useLoanDetailQuery(loanId ?? "");
  const createMutation = useCreateLoanMutation();
  const updateMutation = useUpdateLoanMutation(loanId ?? "");

  const form = useForm<LoanFormValues>({
    resolver: zodResolver(loanFormUiSchema),
    defaultValues: {
      provider: "",
      loanType: "PERSONAL",
      principalRupees: "",
      interestPercent: "",
      tenureMonths: "12",
      overrideEmi: false,
      emiOverrideRupees: "",
      startDate: getTodayCalendarDate(),
      dueDay: "5",
      autopayEnabled: false,
      notes: "",
    },
  });

  useEffect(() => {
    const loan = detailQuery.data;
    if (!loan) return;
    const calculated = calculateEmi(loan.principalPaise, loan.interestRateBps, loan.tenureMonths);
    const hasCustomEmi = calculated !== loan.emiPaise;

    form.reset({
      provider: loan.provider,
      loanType: loan.loanType,
      principalRupees: paiseToRupeeInput(loan.principalPaise),
      interestPercent: bpsToPercentInput(loan.interestRateBps),
      tenureMonths: String(loan.tenureMonths),
      overrideEmi: hasCustomEmi,
      emiOverrideRupees: paiseToRupeeInput(loan.emiPaise),
      startDate: loan.startDate,
      dueDay: String(loan.dueDay),
      autopayEnabled: loan.autopayEnabled,
      notes: loan.notes ?? "",
    });
  }, [detailQuery.data, form]);

  const principalStr = useWatch({ control: form.control, name: "principalRupees" });
  const rateStr = useWatch({ control: form.control, name: "interestPercent" });
  const tenureStr = useWatch({ control: form.control, name: "tenureMonths" });
  const overrideEmi = useWatch({ control: form.control, name: "overrideEmi" });

  const previewStats = useMemo(() => {
    const principalPaise = parseRupeesToPaise(principalStr);
    const bps = parsePercentToBps(rateStr);
    const tenure = Number.parseInt(tenureStr, 10);
    if (
      !principalPaise ||
      principalPaise <= 0 ||
      bps === null ||
      !Number.isInteger(tenure) ||
      tenure < 1
    ) {
      return null;
    }
    try {
      const emiPaise = calculateEmi(principalPaise, bps, tenure);
      const totalPayable = emiPaise * tenure;
      const totalInterest = Math.max(0, totalPayable - principalPaise);
      return { emiPaise, totalInterest, totalPayable };
    } catch {
      return null;
    }
  }, [principalStr, rateStr, tenureStr]);

  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const onSubmit = async (values: LoanFormValues) => {
    setSubmitError(null);
    const principalPaise = parseRupeesToPaise(values.principalRupees);
    const interestRateBps = parsePercentToBps(values.interestPercent);
    const tenureMonths = Number.parseInt(values.tenureMonths, 10);
    const dueDay = Number.parseInt(values.dueDay, 10);
    const emiPaise = values.overrideEmi
      ? (parseRupeesToPaise(values.emiOverrideRupees) ?? undefined)
      : undefined;

    if (!principalPaise || interestRateBps === null) {
      setSubmitError("Check principal and interest values.");
      return;
    }

    const payload = createLoanBodySchema.parse({
      provider: values.provider,
      loanType: values.loanType,
      principalPaise,
      interestRateBps,
      tenureMonths,
      ...(emiPaise !== undefined ? { emiPaise } : {}),
      startDate: values.startDate,
      dueDay,
      autopayEnabled: values.autopayEnabled,
      notes: values.notes.trim() ? values.notes.trim() : null,
    });

    try {
      if (isEditing && loanId) {
        await updateMutation.mutateAsync(payload);
      } else {
        await createMutation.mutateAsync(payload);
      }
      router.back();
    } catch (error) {
      setSubmitError(error instanceof ApiClientError ? error.message : "Could not save loan");
    }
  };

  if (isEditing && detailQuery.isLoading) {
    return (
      <ScreenContainer edges={["bottom", "left", "right"]}>
        <LoadingState message="Loading loan..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer edges={["bottom", "left", "right"]}>
      <Card>
        <View style={styles.sectionHeader}>
          <Ionicons name="business-outline" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Lender & Category</Text>
        </View>

        <Controller
          control={form.control}
          name="provider"
          render={({ field, fieldState }) => (
            <TextField
              label="Lender / Provider"
              placeholder="HDFC Bank"
              leftIcon="business-outline"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <Text style={[styles.label, { color: colors.text }]}>Loan Type</Text>
        <Controller
          control={form.control}
          name="loanType"
          render={({ field }) => (
            <View style={styles.chipWrap}>
              {LOAN_TYPES.map((type) => {
                const selected = field.value === type;
                const meta = getLoanTypeMeta(type);
                return (
                  <Pressable
                    key={type}
                    onPress={() => field.onChange(type)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={meta.icon}
                      size={13}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {meta.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <Ionicons name="calculator-outline" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Loan Terms</Text>
        </View>

        <Controller
          control={form.control}
          name="principalRupees"
          render={({ field, fieldState }) => (
            <TextField
              label="Loan Principal"
              placeholder="500000"
              prefix="₹"
              keyboardType="decimal-pad"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <View style={styles.twoColRow}>
          <View style={styles.flex1}>
            <Controller
              control={form.control}
              name="interestPercent"
              render={({ field, fieldState }) => (
                <TextField
                  label="Interest (p.a.)"
                  placeholder="9.5"
                  suffix="%"
                  keyboardType="decimal-pad"
                  value={field.value}
                  onChangeText={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
          <View style={styles.flex1}>
            <Controller
              control={form.control}
              name="tenureMonths"
              render={({ field, fieldState }) => (
                <TextField
                  label="Tenure"
                  placeholder="36"
                  suffix="mo"
                  keyboardType="number-pad"
                  value={field.value}
                  onChangeText={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
        </View>

        <View
          style={[
            styles.previewBox,
            { backgroundColor: colors.primarySoft, borderColor: colors.primary },
          ]}
        >
          <View style={styles.previewMainRow}>
            <Text style={[styles.previewLabel, { color: colors.textMuted }]}>
              Estimated Monthly EMI
            </Text>
            <Text style={[styles.previewValue, Typography.tabular, { color: colors.primary }]}>
              {previewStats ? formatAmountInr(previewStats.emiPaise, true) : "—"}
            </Text>
          </View>
          {previewStats ? (
            <View style={[styles.previewSubRow, { borderTopColor: colors.border }]}>
              <Text
                style={[styles.previewSubText, Typography.tabular, { color: colors.textMuted }]}
              >
                Total Interest: {formatAmountInr(previewStats.totalInterest)}
              </Text>
              <Text
                style={[styles.previewSubText, Typography.tabular, { color: colors.textMuted }]}
              >
                Total: {formatAmountInr(previewStats.totalPayable)}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.switchRow}>
          <View style={styles.flex1}>
            <Text style={[styles.label, { color: colors.text }]}>Override monthly EMI</Text>
            <Text style={[styles.switchHint, { color: colors.textSubtle }]}>
              Use if your lender charges a custom fixed EMI
            </Text>
          </View>
          <Controller
            control={form.control}
            name="overrideEmi"
            render={({ field }) => (
              <Switch
                value={field.value}
                onValueChange={field.onChange}
                trackColor={{ false: colors.border, true: colors.primarySoft }}
                thumbColor={field.value ? colors.primary : colors.surface}
              />
            )}
          />
        </View>

        {overrideEmi ? (
          <Controller
            control={form.control}
            name="emiOverrideRupees"
            render={({ field, fieldState }) => (
              <TextField
                label="Custom EMI"
                placeholder="16500"
                prefix="₹"
                keyboardType="decimal-pad"
                value={field.value}
                onChangeText={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        ) : null}
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <Ionicons name="calendar-outline" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Schedule & Notes</Text>
        </View>

        <View style={styles.twoColRow}>
          <View style={styles.flex1}>
            <Controller
              control={form.control}
              name="startDate"
              render={({ field, fieldState }) => (
                <TextField
                  label="Start Date"
                  placeholder="2026-12-01"
                  hint="YYYY-MM-DD"
                  value={field.value}
                  onChangeText={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
          <View style={styles.flex1}>
            <Controller
              control={form.control}
              name="dueDay"
              render={({ field, fieldState }) => (
                <TextField
                  label="Due Day"
                  placeholder="5"
                  hint="Day of month (1–31)"
                  keyboardType="number-pad"
                  value={field.value}
                  onChangeText={field.onChange}
                  error={fieldState.error?.message}
                />
              )}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.flex1}>
            <Text style={[styles.label, { color: colors.text }]}>Autopay enabled</Text>
            <Text style={[styles.switchHint, { color: colors.textSubtle }]}>
              Show an Autopay badge on upcoming dues
            </Text>
          </View>
          <Controller
            control={form.control}
            name="autopayEnabled"
            render={({ field }) => (
              <Switch
                value={field.value}
                onValueChange={field.onChange}
                trackColor={{ false: colors.border, true: colors.successSoft }}
                thumbColor={field.value ? colors.success : colors.surface}
              />
            )}
          />
        </View>

        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <TextField
              label="Notes (optional)"
              placeholder="Account / vehicle details"
              leftIcon="document-text-outline"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
      </Card>

      {submitError ? (
        <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <Text style={[styles.error, { color: colors.danger }]}>{submitError}</Text>
        </View>
      ) : null}

      <Button
        title={isEditing ? "Save loan changes" : "Create loan"}
        leftIcon="checkmark-circle-outline"
        loading={createMutation.isPending || updateMutation.isPending}
        onPress={() => {
          void form.handleSubmit(onSubmit)();
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: 2,
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  twoColRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  previewBox: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  previewMainRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  previewValue: {
    fontSize: 20,
    fontWeight: "800",
  },
  previewSubRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
  },
  previewSubText: {
    fontSize: 12,
    fontWeight: "600",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  switchHint: {
    fontSize: 12,
    marginTop: 1,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  error: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
});
