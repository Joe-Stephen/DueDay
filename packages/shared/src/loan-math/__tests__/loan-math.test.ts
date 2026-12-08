import { describe, expect, it } from "vitest";
import { calculateEmi, formatInr, generateSchedule, resolveDueDateForMonth } from "../index.js";

describe("calculateEmi", () => {
  it("computes standard bank reducing-balance EMI for 10,00,000 INR at 9% for 120 months", () => {
    // 10,00,000 INR = 100,000,000 paise; 9.00% = 900 bps
    // Exact = 1,266,757.70... paise -> rounds to 1,266,758 paise (Rs 12,667.58)
    const emi = calculateEmi(100_000_000, 900, 120);
    expect(emi).toBe(1_266_758);
  });

  it("computes standard reducing-balance EMI for 1,00,000 INR at 12% for 12 months", () => {
    // Exact = 888,487.886... paise -> rounds to 888,488 paise (Rs 8,884.88)
    const emi = calculateEmi(10_000_000, 1200, 12);
    expect(emi).toBe(888_488);
  });

  it("computes standard reducing-balance EMI for 5,00,000 INR at 10.5% for 36 months", () => {
    // Exact = 1,625,121.84... paise -> rounds to 1,625,122 paise (Rs 16,251.22)
    const emi = calculateEmi(50_000_000, 1050, 36);
    expect(emi).toBe(1_625_122);
  });

  it("handles 0% interest rate with nearest-paise rounding", () => {
    expect(calculateEmi(1_200_000, 0, 12)).toBe(100_000);
    expect(calculateEmi(10_000, 0, 3)).toBe(3_333);
    expect(calculateEmi(10_000, 0, 6)).toBe(1_667);
  });

  it("handles tenure of 1 month", () => {
    expect(calculateEmi(100_000, 0, 1)).toBe(100_000);
    // 1,00,000 paise at 12% (1% monthly) for 1 month = 101,000 paise
    expect(calculateEmi(100_000, 1200, 1)).toBe(101_000);
  });

  it("throws on invalid inputs", () => {
    expect(() => calculateEmi(0, 900, 12)).toThrow();
    expect(() => calculateEmi(-1000, 900, 12)).toThrow();
    expect(() => calculateEmi(1000.5, 900, 12)).toThrow();
    expect(() => calculateEmi(1000, -1, 12)).toThrow();
    expect(() => calculateEmi(1000, 900, 0)).toThrow();
  });
});

describe("resolveDueDateForMonth", () => {
  it("clamps dueDay 31 to month length in 30-day months and February", () => {
    expect(resolveDueDateForMonth(2025, 0, 31)).toBe("2025-01-31");
    expect(resolveDueDateForMonth(2025, 1, 31)).toBe("2025-02-28");
    expect(resolveDueDateForMonth(2025, 2, 31)).toBe("2025-03-31");
    expect(resolveDueDateForMonth(2025, 3, 31)).toBe("2025-04-30");
  });

  it("handles leap year February for dueDay 29, 30, 31", () => {
    expect(resolveDueDateForMonth(2024, 1, 29)).toBe("2024-02-29");
    expect(resolveDueDateForMonth(2024, 1, 30)).toBe("2024-02-29");
    expect(resolveDueDateForMonth(2024, 1, 31)).toBe("2024-02-29");
    expect(resolveDueDateForMonth(2026, 1, 29)).toBe("2026-02-28");
  });
});

describe("generateSchedule", () => {
  it("generates 120 installments for 10L @ 9% and closes at exact 0 balance", () => {
    const schedule = generateSchedule({
      principalPaise: 100_000_000,
      annualRateBps: 900,
      tenureMonths: 120,
      startDate: "2026-01-05",
      dueDay: 5,
    });

    expect(schedule).toHaveLength(120);
    expect(schedule[0]?.dueDate).toBe("2026-01-05");
    expect(schedule[0]?.interestPaise).toBe(750_000);
    expect(schedule[0]?.amountPaise).toBe(1_266_758);
    expect(schedule[0]?.principalPaise).toBe(516_758);

    const last = schedule.at(-1);
    expect(last?.installmentNo).toBe(120);
    expect(last?.closingBalancePaise).toBe(0);

    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principalPaise, 0);
    expect(totalPrincipal).toBe(100_000_000);

    for (const row of schedule) {
      expect(row.amountPaise).toBe(row.interestPaise + row.principalPaise);
      expect(row.closingBalancePaise).toBeGreaterThanOrEqual(0);
    }
  });

  it("absorbs remainder on final installment for 0% interest", () => {
    const schedule = generateSchedule({
      principalPaise: 10_000,
      annualRateBps: 0,
      tenureMonths: 3,
      startDate: "2026-01-10",
      dueDay: 10,
    });

    expect(schedule.map((row) => row.amountPaise)).toEqual([3_333, 3_333, 3_334]);
    expect(schedule.every((row) => row.interestPaise === 0)).toBe(true);
    expect(schedule.at(-1)?.closingBalancePaise).toBe(0);
  });

  it("handles tenure of 1 month cleanly", () => {
    const schedule = generateSchedule({
      principalPaise: 250_000,
      annualRateBps: 1200,
      tenureMonths: 1,
      startDate: "2026-03-01",
      dueDay: 15,
    });

    expect(schedule).toHaveLength(1);
    expect(schedule[0]).toEqual({
      installmentNo: 1,
      dueDate: "2026-03-15",
      amountPaise: 252_500,
      interestPaise: 2_500,
      principalPaise: 250_000,
      closingBalancePaise: 0,
    });
  });

  it("rolls to next month when startDate is after that month's dueDay and clamps month-end dates without drifting", () => {
    const schedule = generateSchedule({
      principalPaise: 300_000,
      annualRateBps: 0,
      tenureMonths: 4,
      startDate: "2024-01-31",
      dueDay: 31,
    });

    expect(schedule.map((row) => row.dueDate)).toEqual([
      "2024-01-31",
      "2024-02-29",
      "2024-03-31",
      "2024-04-30",
    ]);

    const rolled = generateSchedule({
      principalPaise: 200_000,
      annualRateBps: 0,
      tenureMonths: 3,
      startDate: "2025-01-20",
      dueDay: 5,
    });

    expect(rolled.map((row) => row.dueDate)).toEqual(["2025-02-05", "2025-03-05", "2025-04-05"]);
  });

  it("supports an explicit EMI override and validates minimum interest coverage", () => {
    const schedule = generateSchedule({
      principalPaise: 1_000_000,
      annualRateBps: 1200,
      tenureMonths: 12,
      startDate: "2026-01-01",
      dueDay: 5,
      emiPaiseOverride: 100_000,
    });

    expect(schedule[0]?.amountPaise).toBe(100_000);
    expect(schedule.at(-1)?.closingBalancePaise).toBe(0);
    expect(schedule.reduce((s, r) => s + r.principalPaise, 0)).toBe(1_000_000);

    expect(() =>
      generateSchedule({
        principalPaise: 1_000_000,
        annualRateBps: 1200,
        tenureMonths: 12,
        startDate: "2026-01-01",
        dueDay: 5,
        emiPaiseOverride: 5_000,
      }),
    ).toThrow();
  });
});

describe("formatInr", () => {
  it("formats paise using Indian numbering without float precision bugs", () => {
    expect(formatInr(0)).toBe("₹0");
    expect(formatInr(0, { showDecimals: true })).toBe("₹0.00");
    expect(formatInr(105)).toBe("₹1.05");
    expect(formatInr(1_266_758)).toBe("₹12,667.58");
    expect(formatInr(100_000_000)).toBe("₹10,00,000");
    expect(formatInr(100_000_000, { showDecimals: true })).toBe("₹10,00,000.00");
    expect(formatInr(-150_050)).toBe("-₹1,500.50");
  });
});
