import { describe, expect, it } from "vitest";
import { subscribeDayCombos } from "@/lib/subscribe-day";
import {
  applyComboDiscount,
  buildInstallmentSchedule,
  combineSchedules,
  comboPercentChoices,
  withComboPercent,
  findCombo,
  floorBaht,
  searchModels,
  buildYearlySummary,
  contractLabel,
  getPriceList,
  groupByModel,
  periodLabel,
  salePointOf,
  type PriceListItem,
} from "./price-list";

const base: PriceListItem = {
  id: "t",
  page: 1,
  category: "ตู้เย็น",
  saleType: "Subscription",
  model: "TEST",
  details: [],
  contract: "5Y_Visit",
  contractMonths: 60,
  serviceCycle: "ทุกๆ 12 เดือน",
  regularPrice: 849,
  advancePayment: null,
  advanceMonths: null,
  paymentTerms: "",
  promotion: [],
  bills: [
    { from: 1, to: 1, amount: 149 },
    { from: 2, to: 12, amount: 424 },
    { from: 13, to: 60, amount: 849 },
  ],
  promoPrice: null,
  discount: null,
  policy: "",
  image: null,
  controlStock: false,
  temporarilyClosed: false,
};

/** December 2569 PDF combo, fixed here so the overlap rules do not depend on this month's import. */
const decemberPdfCombos = (["new", "existing"] as const).map((customer) => ({
  name: `COMBO_DEC_${customer}`,
  page: 2,
  customer,
  minUnits: customer === "new" ? 2 : 1,
  percent: 10,
  from: "2026-12-08",
  to: "2026-12-31",
}));

describe("buildInstallmentSchedule", () => {
  it("follows the PDF bill ranges and totals the contract", () => {
    const s = buildInstallmentSchedule(base)!;
    expect(s.rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 1, 149],
      [2, 12, 424],
      [13, 60, 849],
    ]);
    expect(s.total).toBe(149 + 11 * 424 + 48 * 849);
    expect(s.savings).toBe(60 * 849 - s.total);
  });

  it("fills missing months with the regular price", () => {
    const s = buildInstallmentSchedule({ ...base, bills: [{ from: 1, to: 9, amount: 99 }] })!;
    expect(s.rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 9, 99],
      [10, 60, 849],
    ]);
  });

  it("uses the regular price for the whole contract when there is no promotion", () => {
    const s = buildInstallmentSchedule({ ...base, bills: [] })!;
    expect(s.rows).toHaveLength(1);
    expect(s.total).toBe(60 * 849);
    expect(s.savings).toBe(0);
  });

  it("adds the advance payment on top of the bills (PDF example: OLED83C6)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      contract: "No Service / 5Y",
      regularPrice: 2999,
      advancePayment: 8994,
      bills: [
        { from: 1, to: 6, amount: 1499 },
        { from: 7, to: 12, amount: 1500 },
        { from: 13, to: 60, amount: 2999 },
      ],
    })!;
    expect(s.total).toBe(170940);
    expect(s.savings).toBe(9000);
  });

  it("makes the advance the first bill (paid on contract day)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      regularPrice: 749,
      advancePayment: 2244,
      bills: [{ from: 1, to: 12, amount: 374.5 }],
    })!;
    expect(s.rows[0].amount).toBe(374);
    expect(s.firstBill).toBe(2244);
    expect(buildInstallmentSchedule(base)!.firstBill).toBe(buildInstallmentSchedule(base)!.rows[0].amount);
  });

  it("adds each contract's first bill in an order: advance + the other's bill 1 (2,244 + 149)", () => {
    const withAdvance = buildInstallmentSchedule({
      ...base,
      regularPrice: 749,
      advancePayment: 2244,
      bills: [{ from: 1, to: 12, amount: 374.5 }],
    })!;
    const plain = buildInstallmentSchedule({ ...base, regularPrice: 149, bills: [] })!;
    const order = combineSchedules([
      { schedule: withAdvance, regularPrice: 749 },
      { schedule: plain, regularPrice: 149 },
    ])!;
    expect(order.firstBill).toBe(2244 + 149);
  });

  it("returns no schedule for outright sales", () => {
    expect(buildInstallmentSchedule({ ...base, saleType: "Outright", contractMonths: 24 })).toBeNull();
  });
});

/**
 * @why Stretch averages × months add back up to the order total (before rounding down).
 * @why Sale point counts each unit once (its whole-contract average), not every stretch.
 * @why 449 − 10% = 404.1 → 404 − 224.5 → 179
 * @why A: 99 kept, 99 − 84.15→84 = 15 moves on; bill 2 = 799 − 15% = 679.15 → 679 − 15 = 664.
 * @why B: 149 kept, 149 − 126.65→126 = 23 moves on; bill 2 = 551.65 → 551 − 23 = 528.
 * @why Without a fixed-price promo, bill 1 is discounted directly.
 * @why Microwave MS4295DIS: 119/month, no promo; LG charges 119 on bill 1 even with the 15% combo.
 * @why 119 − 15% = 101.15 → 101; bill 1 keeps 119, the 18 comes off bill 2: 101 − 18 = 83.
 */
describe("averages and combos", () => {
  it("splits the order average where a shorter contract ends (5 + 7 years)", () => {
    const flat = (months: number, price: number) =>
      buildInstallmentSchedule({ ...base, contractMonths: months, regularPrice: price, bills: [] })!;
    const order = combineSchedules([
      { schedule: flat(60, 1000), regularPrice: 1000 },
      { schedule: flat(84, 500), regularPrice: 500 },
    ])!;
    expect(order.periods?.map((p) => [p.from, p.to, p.average, p.regularMonthly])).toEqual([
      [1, 60, 1500, 1500],
      [61, 84, 500, 500],
    ]);
    expect(order.periods?.map(periodLabel)).toEqual(["เดือนที่ 1–60", "เดือนที่ 61–84"]);
  });

  it("adds per-unit averages of each unit's own bills in every stretch", () => {
    const promo = (months: number, price: number) =>
      buildInstallmentSchedule({
        ...base,
        contractMonths: months,
        regularPrice: price,
        bills: [{ from: 1, to: 3, amount: 1 }],
      })!;
    const a = promo(60, 999);
    const b = promo(84, 499);
    const order = combineSchedules([
      { schedule: a, regularPrice: 999 },
      { schedule: b, regularPrice: 499 },
    ])!;
    expect(order.periods?.map((p) => p.average)).toEqual([
      floorBaht((3 + 57 * 999) / 60) + floorBaht((3 + 57 * 499) / 60),
      499,
    ]);
    expect(order.periods!.reduce((sum, p) => sum + p.total, 0)).toBe(order.total);
    expect(order.periods?.every((p) => Number.isInteger(p.average))).toBe(true);
    expect(salePointOf(order)).toBe(floorBaht(a.averageMonthly) + floorBaht(b.averageMonthly));
  });

  it("same-length order: sale point = each unit's rounded-down average added up", () => {
    const a = buildInstallmentSchedule({
      ...base,
      regularPrice: 999,
      bills: [{ from: 1, to: 1, amount: 1 }],
    })!;
    const b = buildInstallmentSchedule({
      ...base,
      regularPrice: 499,
      bills: [{ from: 1, to: 1, amount: 1 }],
    })!;
    const order = combineSchedules([
      { schedule: a, regularPrice: 999 },
      { schedule: b, regularPrice: 499 },
    ])!;
    expect(salePointOf(order)).toBe(floorBaht(a.averageMonthly) + floorBaht(b.averageMonthly));
  });

  it("keeps one average when every contract is the same length", () => {
    const s = buildInstallmentSchedule(base)!;
    expect(
      combineSchedules([
        { schedule: s, regularPrice: 849 },
        { schedule: s, regularPrice: 849 },
      ])!.periods,
    ).toBeUndefined();
  });

  it("averages everything paid over the contract months", () => {
    const s = buildInstallmentSchedule(base)!;
    expect(s.averageMonthly).toBeCloseTo(s.total / 60);
    expect(s.averageMonthly).toBeLessThan(849);
  });

  it("takes the combo % off each bill after the promo (PDF p.60: 2,999 − 1,499 − 225 = 1,275)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      regularPrice: 2999,
      bills: [{ from: 1, to: 12, amount: 1500 }],
    })!;
    const combo = applyComboDiscount(s, 15);
    expect(combo.rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 12, 1275],
      [13, 60, 2549],
    ]);
    expect(combo.regularTotal).toBe(s.regularTotal);
  });

  it("keeps the advance pay-back out of the combo % (PDF p.60: total 145,296)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      contract: "No Service / 5Y",
      regularPrice: 2999,
      advancePayment: 8994,
      bills: [
        { from: 1, to: 6, amount: 1500 },
        { from: 7, to: 12, amount: 1500 },
        { from: 13, to: 60, amount: 2999 },
      ],
    })!;
    expect(s.rows.map((r) => r.advanceDeduction ?? 0)).toEqual([0, 1499, 0]);
    const combo = applyComboDiscount(s, 15);
    expect(combo.rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 6, 1275],
      [7, 12, 1050],
      [13, 60, 2549],
    ]);
    expect(combo.total).toBe(145296);
  });

  it("pays back exactly the advance when the PDF prints the half price rounded down (Jan PDF p.44: OLED77C6)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      contract: "No Service / 5Y",
      regularPrice: 2199,
      advancePayment: 6594,
      bills: [
        { from: 1, to: 6, amount: 1099 },
        { from: 7, to: 12, amount: 1099 },
        { from: 13, to: 60, amount: 2199 },
      ],
    })!;
    expect(applyComboDiscount(s, 15).rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 6, 934],
      [7, 12, 770],
      [13, 60, 1869],
    ]);
  });

  it("treats a 12-bill half price with a 6-month advance as pay-back only (27GX704A-B)", () => {
    const s = buildInstallmentSchedule({
      ...base,
      contract: "No Service / 5Y",
      regularPrice: 449,
      advancePayment: 2694,
      bills: [
        { from: 1, to: 12, amount: 224.5 },
        { from: 13, to: 60, amount: 449 },
      ],
    })!;
    expect(s.rows[0].amount).toBe(224);
    expect(applyComboDiscount(s, 10).rows[0].amount).toBe(179);
    expect(
      buildInstallmentSchedule(
        { ...base, regularPrice: 449, advancePayment: 2694, bills: [{ from: 1, to: 12, amount: 224.5 }] },
        { promo: false },
      )!.rows[0].amount,
    ).toBe(224);
  });

  it("collects a fixed first bill as is and takes its combo discount off bill 2", () => {
    const a = buildInstallmentSchedule({
      ...base,
      regularPrice: 799,
      promotion: ["ราคา 99.- (1 รอบบิลแรก)"],
      bills: [{ from: 1, to: 1, amount: 99 }],
    })!;
    const b = buildInstallmentSchedule({
      ...base,
      regularPrice: 649,
      promotion: ["ราคา 149.- (1 รอบบิลแรก)"],
      bills: [{ from: 1, to: 1, amount: 149 }],
    })!;
    expect(a.fixedFirstBill).toBe(true);
    const ca = applyComboDiscount(a, 15);
    const cb = applyComboDiscount(b, 15);
    expect(ca.rows.slice(0, 3).map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 1, 99],
      [2, 2, 664],
      [3, 60, 679],
    ]);
    expect(cb.rows.slice(0, 2).map((r) => r.amount)).toEqual([149, 530]);
    const both = combineSchedules([
      { schedule: ca, regularPrice: 799 },
      { schedule: cb, regularPrice: 649 },
    ])!;
    expect(both.rows.slice(0, 3).map((r) => r.amount)).toEqual([248, 1194, 1231]);
    expect(applyComboDiscount(buildInstallmentSchedule(base)!, 15).rows[0].amount).toBe(127);
  });

  it.each([
    [849, 60, 9, 424, 40062],
    [749, 60, 9, 374, 35349],
    [649, 84, 12, 324, 43044],
    [1949, 84, 8, 974, 132556],
    [2149, 60, 0, 2149, 109620],
  ])("totals the 15% combo like the Jan PDF net price pages: %i x %i months", (price, months, n, promo, total) => {
    const s = buildInstallmentSchedule({
      ...base,
      contractMonths: months,
      regularPrice: price,
      advanceMonths: 1,
      paymentTerms: "1st Payment 1M",
      bills: n ? [{ from: 1, to: n, amount: promo }] : [],
    })!;
    expect(applyComboDiscount(s, 15).total).toBe(total);
  });

  it("collects a 1-month advance (1st Payment 1M) in full and takes its combo discount off bill 2", () => {
    const microwave = buildInstallmentSchedule({
      ...base,
      regularPrice: 119,
      advanceMonths: 1,
      paymentTerms: "1st Payment 1M (Advance Payment/ 1 month **ยกเว้น OUTRIGHT)",
      bills: [],
    })!;
    expect(microwave.fixedFirstBill).toBe(true);
    expect(applyComboDiscount(microwave, 15).rows.map((r) => [r.from, r.to, r.amount])).toEqual([
      [1, 1, 119],
      [2, 2, 83],
      [3, 60, 101],
    ]);
  });

  it("adds contracts of different lengths month by month", () => {
    const a = buildInstallmentSchedule(base)!;
    const b = buildInstallmentSchedule({ ...base, contractMonths: 24, regularPrice: 500, bills: [] })!;
    const both = combineSchedules([
      { schedule: a, regularPrice: 849 },
      { schedule: b, regularPrice: 500 },
    ])!;
    expect(both.months).toBe(60);
    expect(both.rows[0]).toMatchObject({ from: 1, to: 1, amount: 649, isPromotion: true });
    expect(both.rows.at(-1)).toMatchObject({ from: 25, to: 60, amount: 849, isPromotion: false });
    expect(both.total).toBe(a.total + b.total);
  });

  it("finds the combo for the date and counts units still needed", () => {
    expect(getPriceList().combos.length).toBeGreaterThan(0);
    const combos = decemberPdfCombos;
    const newer = findCombo(combos, "new", 1, "2026-12-20");
    expect(newer.combo?.percent).toBe(10);
    expect(newer).toMatchObject({ qualifies: false, unitsNeeded: 1 });
    expect(findCombo(combos, "existing", 1, "2026-12-20").qualifies).toBe(true);
    expect(findCombo(combos, "new", 2, "2026-12-05").combo).toBeNull();
    expect(findCombo(combos, "new", 2, "2027-01-01").combo).toBeNull();
  });

  it("picks the larger discount when a campaign overlaps the PDF combo", () => {
    const combos = decemberPdfCombos;
    const campaign = combos.map((c) => ({ ...c, percent: 15, from: "2026-12-10", to: "2026-12-15" }));
    const all = [...combos, ...campaign];
    expect(findCombo(all, "new", 2, "2026-12-12").combo?.percent).toBe(15);
    expect(findCombo(all, "new", 2, "2026-12-20").combo?.percent).toBe(10);
  });

  it("Happy Subscribe Day 15% outranks the PDF combo 10% on 11–20 Dec, December Combo (10%, ties the PDF) to 25 Dec, then Year-End Celebration 15%", () => {
    const pdf = decemberPdfCombos.map((c) => ({ ...c, source: "pdf" as const }));
    const all = [...pdf, ...subscribeDayCombos];
    for (const [customer, units] of [["new", 2], ["existing", 1]] as const) {
      const found = findCombo(all, customer, units, "2026-12-11");
      expect(found).toMatchObject({ qualifies: true, combo: { percent: 15, source: "campaign" } });
      expect(found.combo?.minUnits).toBe(pdf.find((c) => c.customer === customer)!.minUnits);
      expect(findCombo(all, customer, units, "2026-12-20").combo).toMatchObject({ percent: 15, source: "campaign" });
      expect(findCombo(all, customer, units, "2026-12-10").combo).toMatchObject({ percent: 10, source: "pdf" });
      expect(findCombo(all, customer, units, "2026-12-21").combo).toMatchObject({
        percent: 10,
        source: "campaign",
        label: "December Combo",
      });
      expect(findCombo(all, customer, units, "2026-12-25").combo).toMatchObject({ percent: 10 });
      for (const day of ["2026-12-26", "2026-12-31"]) {
        expect(findCombo(all, customer, units, day).combo).toMatchObject({
          percent: 15,
          source: "campaign",
          label: "Year-End Celebration",
        });
      }
    }
  });

  it("applies the combo percent staff picked without changing who qualifies", () => {
    const all = [...getPriceList().combos.map((c) => ({ ...c, source: "pdf" as const })), ...subscribeDayCombos];
    expect(withComboPercent(all, null)).toBe(all);
    for (const percent of comboPercentChoices) {
      const picked = withComboPercent(all, percent);
      expect(findCombo(picked, "new", 2, "2026-12-15")).toMatchObject({ qualifies: true, combo: { percent } });
      expect(findCombo(picked, "new", 1, "2026-12-15")).toMatchObject({ qualifies: false, unitsNeeded: 1 });
      expect(findCombo(picked, "existing", 1, "2026-12-25")).toMatchObject({ qualifies: true, combo: { percent } });
    }
  });
});

describe("buildInstallmentSchedule promo: false", () => {
  it("bills every month at the regular fee", () => {
    const s = buildInstallmentSchedule(base, { promo: false })!;
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ amount: 849, months: 60, isPromotion: false });
    expect(s.savings).toBe(0);
  });
});

describe("buildYearlySummary", () => {
  it("splits the contract into 12-bill years with per-month amounts", () => {
    const years = buildYearlySummary(buildInstallmentSchedule(base)!);
    expect(years).toHaveLength(5);
    expect(years[0]).toMatchObject({ from: 1, to: 12, total: 149 + 11 * 424 });
    expect(years[0].parts.map((p) => [p.amount, p.months])).toEqual([
      [149, 1],
      [424, 11],
    ]);
    expect(years[1].parts.map((p) => [p.amount, p.months])).toEqual([[849, 12]]);
    expect(years.reduce((n, y) => n + y.total, 0)).toBe(buildInstallmentSchedule(base)!.billsTotal);
  });

  it("merges equal amounts from adjacent PDF ranges", () => {
    const years = buildYearlySummary(
      buildInstallmentSchedule({
        ...base,
        bills: [
          { from: 1, to: 6, amount: 649 },
          { from: 7, to: 12, amount: 649 },
        ],
      })!,
    );
    expect(years[0].parts.map((p) => [p.amount, p.months])).toEqual([[649, 12]]);
  });
});

describe("price list data", () => {
  it("has a schedule covering every Subscription contract month", () => {
    const { items } = getPriceList();
    expect(items.length).toBeGreaterThan(0);
    for (const item of items.filter((i) => i.saleType === "Subscription")) {
      const s = buildInstallmentSchedule(item);
      expect(s, item.id).not.toBeNull();
      expect(
        s!.rows.reduce((n, r) => n + r.months, 0),
        item.id,
      ).toBe(item.contractMonths);
    }
  });

  it("groups options by model and labels contracts", () => {
    const models = groupByModel(getPriceList().items);
    expect(new Set(models.map((m) => m.model)).size).toBe(models.length);
    expect(contractLabel({ ...base, contract: "7Y_Self" })).toBe("7 ปี · Self");
    expect(
      contractLabel({ ...base, contract: "5Y_Visit", serviceCycle: "ทุกๆ 6เดือน" }, { cycle: true }),
    ).toBe("5 ปี · Visit · ทุก 6 เดือน");
    expect(
      contractLabel({ ...base, contract: "No Service / 5Y", serviceCycle: "No Service" }, { cycle: true }),
    ).toBe("5 ปี · No Service");
    expect(contractLabel({ ...base, contract: "No Service / 5Y", serviceCycle: "No Service" })).toBe(
      "5 ปี · No Service",
    );
  });
});

/** @why A promo cell merged over Visit+Self rows, or a heading whose "st" is superscript, used to drop these fields silently. */
describe("imported price list completeness", () => {
  const plans = getPriceList().items.filter((i) => i.saleType === "Subscription");
  const label = (i: PriceListItem) => `p.${i.page} ${i.model} ${i.contract}`;

  it("names the promotion on every plan whose bills are discounted", () => {
    const silent = plans.filter(
      (i) => i.bills.some((b) => b.amount < i.regularPrice) && i.promotion.length === 0,
    );
    expect(silent.map(label)).toEqual([]);
  });

  it("flags models LG marks as temporarily closed and keeps the mark out of the specs", () => {
    const closed = new Set(plans.filter((i) => i.temporarilyClosed).map((i) => i.model));
    expect([...closed]).toEqual(["SAQ24B"]);
    expect(plans.filter((i) => i.details.some((d) => /Temporary Closed/i.test(d))).map(label)).toEqual([]);
  });

  it("prints one readable BTU per air conditioner, near the size in its model code", () => {
    const wrong = plans.filter((i) => {
      if (!/ปรับอากาศ/.test(i.category)) return false;
      const btu = i.details.filter((d) => /Btu/i.test(d));
      const size = Number(i.model.match(/(?:ART|SAQ|SIQ|ZT[14]Q)(\d{2})/)?.[1]) * 1000;
      return btu.length !== 1 || Math.abs(Number(btu[0].replace(/\D/g, "")) - size) > 2000;
    });
    expect(wrong.map(label)).toEqual([]);
  });

  it("states the advance payment on every plan", () => {
    expect(plans.filter((i) => !i.advanceMonths || !i.paymentTerms).map(label)).toEqual([]);
  });
});

describe("searchModels", () => {
  const models = groupByModel(getPriceList().items);
  const names = (q: string) => searchModels(models, q).map((m) => m.model);

  it("matches model codes ignoring dashes, dots and spaces", () => {
    expect(names("gv b25")[0]).toMatch(/^GV-B25/);
    expect(names("wd518")).toContain("WD516AN / WD518AN");
  });

  it("requires every word and understands everyday words", () => {
    const air = searchModels(models, "แอร์");
    expect(air.length).toBeGreaterThan(0);
    expect(air.every((m) => m.category.includes("เครื่องปรับอากาศ"))).toBe(true);
    expect(names("ทีวี oled").every((n) => /OLED/.test(n))).toBe(true);
    expect(names("ตู้เย็น zzzz")).toEqual([]);
  });

  it("searches details and promotions too", () => {
    expect(names("น้ำเงิน")).toContain("WD516AN / WD518AN");
    expect(searchModels(models, "  ")).toHaveLength(models.length);
  });
});
