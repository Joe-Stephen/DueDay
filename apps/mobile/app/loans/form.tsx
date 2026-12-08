import {
  calculateEmi,
  createLoanBodySchema,
  loanTypeSchema,
  type LoanType,
} from "@emi-tracker/shared";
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
import { Radius, Spacing } from "@/theme/tokens";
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

  const previewEmiPaise = useMemo(() => {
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
      return calculateEmi(principalPaise, bps, tenure);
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
      <ScreenContainer>
        <LoadingState message="Loading loan..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <Card>
        <Controller
          control={form.control}
          name="provider"
          render={({ field, fieldState }) => (
            <TextField
              label="Lender / Provider"
              placeholder="HDFC Bank"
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
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {type.replace("_", " ")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        />

        <Controller
          control={form.control}
          name="principalRupees"
          render={({ field, fieldState }) => (
            <TextField
              label="Principal (₹)"
              placeholder="500000"
              keyboardType="decimal-pad"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <Controller
          control={form.control}
          name="interestPercent"
          render={({ field, fieldState }) => (
            <TextField
              label="Annual Interest Rate (%)"
              placeholder="9.5"
              keyboardType="decimal-pad"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <Controller
          control={form.control}
          name="tenureMonths"
          render={({ field, fieldState }) => (
            <TextField
              label="Tenure (months)"
              placeholder="36"
              keyboardType="number-pad"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <View style={[styles.previewBox, { backgroundColor: colors.primarySoft }]}>
          <Text style={[styles.previewLabel, { color: colors.textMuted }]}>Calculated EMI</Text>
          <Text style={[styles.previewValue, { color: colors.primary }]}>
            {previewEmiPaise !== null ? formatAmountInr(previewEmiPaise, true) : "—"}
          </Text>
        </View>

        <View style={styles.switchRow}>
          <Text style={[styles.label, { color: colors.text }]}>Override monthly EMI</Text>
          <Controller
            control={form.control}
            name="overrideEmi"
            render={({ field }) => <Switch value={field.value} onValueChange={field.onChange} />}
          />
        </View>

        {overrideEmi ? (
          <Controller
            control={form.control}
            name="emiOverrideRupees"
            render={({ field, fieldState }) => (
              <TextField
                label="Custom EMI (₹)"
                placeholder="16500"
                keyboardType="decimal-pad"
                value={field.value}
                onChangeText={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        ) : null}

        <Controller
          control={form.control}
          name="startDate"
          render={({ field, fieldState }) => (
            <TextField
              label="Start Date (YYYY-MM-DD)"
              placeholder="2026-12-01"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <Controller
          control={form.control}
          name="dueDay"
          render={({ field, fieldState }) => (
            <TextField
              label="Monthly Due Day (1–31)"
              placeholder="5"
              keyboardType="number-pad"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        <View style={styles.switchRow}>
          <Text style={[styles.label, { color: colors.text }]}>Autopay enabled</Text>
          <Controller
            control={form.control}
            name="autopayEnabled"
            render={({ field }) => <Switch value={field.value} onValueChange={field.onChange} />}
          />
        </View>

        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <TextField
              label="Notes (optional)"
              placeholder="Account / vehicle details"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />

        {submitError ? (
          <Text style={[styles.error, { color: colors.danger }]}>{submitError}</Text>
        ) : null}

        <Button
          title={isEditing ? "Save loan changes" : "Create loan"}
          loading={createMutation.isPending || updateMutation.isPending}
          onPress={() => {
            void form.handleSubmit(onSubmit)();
          }}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  previewBox: {
    borderRadius: Radius.md,
    padding: Spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  previewValue: {
    fontSize: 18,
    fontWeight: "800",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
  },
  error: {
    fontSize: 13,
  },
});
