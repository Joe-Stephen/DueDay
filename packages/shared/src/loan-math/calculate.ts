import { generateDueDates, parseCalendarDate } from "./dates.js";

export interface GenerateScheduleInput {
  principalPaise: number;
  annualRateBps: number;
  tenureMonths: number;
  startDate: string;
  dueDay: number;
  emiPaiseOverride?: number;
  startInstallmentNo?: number;
}

export interface GeneratedInstallment {
  installmentNo: number;
  dueDate: string;
  amountPaise: number;
  interestPaise: number;
  principalPaise: number;
  closingBalancePaise: number;
}

function assertSafePositiveInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive safe integer, got ${value}`);
  }
}

function assertSafeNonNegativeInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer, got ${value}`);
  }
}

export function calculateEmi(
  principalPaise: number,
  annualRateBps: number,
  tenureMonths: number,
): number {
  assertSafePositiveInt(principalPaise, "principalPaise");
  assertSafeNonNegativeInt(annualRateBps, "annualRateBps");
  assertSafePositiveInt(tenureMonths, "tenureMonths");

  if (annualRateBps === 0) {
    return Math.round(principalPaise / tenureMonths);
  }

  const monthlyRate = annualRateBps / 120_000;
  const growthFactor = Math.pow(1 + monthlyRate, tenureMonths);
  const rawEmi = (principalPaise * monthlyRate * growthFactor) / (growthFactor - 1);

  return Math.round(rawEmi);
}

export function generateSchedule(input: GenerateScheduleInput): GeneratedInstallment[] {
  const {
    principalPaise,
    annualRateBps,
    tenureMonths,
    startDate,
    dueDay,
    emiPaiseOverride,
    startInstallmentNo = 1,
  } = input;

  assertSafePositiveInt(principalPaise, "principalPaise");
  assertSafeNonNegativeInt(annualRateBps, "annualRateBps");
  assertSafePositiveInt(tenureMonths, "tenureMonths");
  assertSafePositiveInt(startInstallmentNo, "startInstallmentNo");
  parseCalendarDate(startDate);

  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new RangeError(`dueDay must be an integer between 1 and 31, got ${dueDay}`);
  }

  if (emiPaiseOverride !== undefined) {
    assertSafePositiveInt(emiPaiseOverride, "emiPaiseOverride");
  }

  const baseEmi = emiPaiseOverride ?? calculateEmi(principalPaise, annualRateBps, tenureMonths);
  const dueDates = generateDueDates(startDate, dueDay, tenureMonths);
  const schedule: GeneratedInstallment[] = [];

  let balance = principalPaise;

  for (let index = 0; index < tenureMonths; index += 1) {
    if (balance <= 0) {
      break;
    }

    const dueDate = dueDates[index];
    if (dueDate === undefined) {
      throw new Error(`Missing dueDate for installment index ${index}`);
    }

    const interestPaise = annualRateBps === 0 ? 0 : Math.round((balance * annualRateBps) / 120_000);
    const isLastPlanned = index === tenureMonths - 1;

    let principalComponent: number;
    if (isLastPlanned) {
      principalComponent = balance;
    } else {
      if (baseEmi < interestPaise) {
        throw new RangeError(
          `EMI (${baseEmi} paise) must be at least monthly interest (${interestPaise} paise)`,
        );
      }
      principalComponent = Math.min(balance, baseEmi - interestPaise);
    }

    const amountPaise = interestPaise + principalComponent;
    const closingBalancePaise = balance - principalComponent;

    schedule.push({
      installmentNo: startInstallmentNo + index,
      dueDate,
      amountPaise,
      interestPaise,
      principalPaise: principalComponent,
      closingBalancePaise,
    });

    balance = closingBalancePaise;
  }

  return schedule;
}
