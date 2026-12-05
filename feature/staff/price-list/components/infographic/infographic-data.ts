import {
  applyComboDiscount,
  buildInstallmentSchedule,
  buildYearlySummary,
  combineSchedules,
  contractLabel,
  findCombo,
  floorBaht,
  salePointOf,
  type ComboPromotion,
  type InstallmentSchedule,
  type YearSummary,
} from "@/lib/price-list";
import type { CartLine } from "../price-list-cart";
import type { PromoSettings } from "../promo-bar";

export type InfographicProduct = {
  model: string;
  category: string;
  image: string | null;
  contract: string;
  units: number;
  /** One unit's schedule with the same item promo / combo % as the order. */
  schedule: InstallmentSchedule;
  firstBill: number;
  average: number;
  regularPrice: number;
  promotion: string[];
  /** Detail lines from the price list (specs for the compare image). */
  details: string[];
};

export type InfographicData = {
  customer: "new" | "existing";
  products: InfographicProduct[];
  units: number;
  /** All units added up, month by month. */
  combined: InstallmentSchedule;
  years: YearSummary[];
  salePoint: number;
  comboPercent: number;
  comboName: string | null;
  period: string;
  /** Bangkok date the image was made, YYYY-MM-DD. */
  today: string;
  /**
   * Compare image: spec rows in the order the staff arranged them. Ids are built-in labels
   * (see specOrder) or "sheet:<label>" for extra specs. Unset = the default built-in rows.
   */
  specRows?: string[];
};

/**
 * The order as the cart prices it (same item promo and combo rules), shaped for the
 * downloadable images. Outright rows are left out — the images show monthly payments only.
 */
export function buildInfographicData({
  lines,
  combos,
  customer,
  today,
  promo,
  period,
}: {
  lines: CartLine[];
  combos: ComboPromotion[];
  customer: "new" | "existing";
  today: string;
  promo: PromoSettings;
  period: string;
}): InfographicData | null {
  const subs = lines.filter((l) => l.item.saleType !== "Outright" && buildInstallmentSchedule(l.item));
  if (subs.length === 0) return null;
  const { combo, qualifies } = findCombo(combos, customer, subs.length, today);
  const comboPercent = promo.combo && qualifies && combo ? combo.percent : 0;

  const priced = subs.map((l) => ({
    line: l,
    schedule: applyComboDiscount(buildInstallmentSchedule(l.item, { promo: promo.item })!, comboPercent),
  }));
  const combined = combineSchedules(
    priced.map((p) => ({ schedule: p.schedule, regularPrice: p.line.item.regularPrice })),
  )!;

  const products = [...Map.groupBy(priced, (p) => p.line.item.id).values()].map((group) => {
    const { line, schedule } = group[0];
    return {
      model: line.item.model,
      category: line.item.category,
      image: line.image,
      contract: contractLabel(line.item, { cycle: true }),
      units: group.length,
      schedule,
      firstBill: schedule.firstBill,
      average: floorBaht(schedule.averageMonthly),
      regularPrice: line.item.regularPrice,
      promotion: promo.item ? line.item.promotion : [],
      details: line.item.details,
    };
  });

  return {
    customer,
    products,
    units: subs.length,
    combined,
    years: buildYearlySummary(combined),
    salePoint: salePointOf(combined),
    comboPercent,
    comboName: comboPercent ? (combo?.name ?? null) : null,
    period,
    today,
  };
}

const TH_MONTHS_FULL = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

/** "2026-12-05" → "5 ธันวาคม 2569". */
export function thaiLongDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${TH_MONTHS_FULL[m - 1]} ${y + 543}`;
}

/** "งวด 1–9" / "งวด 10". */
export function billRange(from: number, to: number): string {
  return from === to ? `งวด ${from}` : `งวด ${from}–${to}`;
}

/**
 * "แยกรายเครื่อง": one image per product line, priced for 1 unit (same item promo and the
 * order's combo %), so each product can be posted or sent on its own.
 */
export function splitInfographicData(data: InfographicData): InfographicData[] {
  return data.products.map((p) => ({
    ...data,
    products: [{ ...p, units: 1 }],
    units: 1,
    combined: p.schedule,
    years: buildYearlySummary(p.schedule),
    salePoint: p.average,
  }));
}

/**
 * Compare images: products of the same category side by side (price per unit + key specs),
 * up to 4 per image. Categories with a single product are left out — nothing to compare.
 */
export const COMPARE_PER_IMAGE = 4;
export function compareInfographicData(data: InfographicData): InfographicData[] {
  const groups = [...Map.groupBy(data.products, (p) => p.category).values()].filter((g) => g.length > 1);
  return groups.flatMap((group) =>
    Array.from({ length: Math.ceil(group.length / COMPARE_PER_IMAGE) }, (_, i) => {
      const products = group
        .slice(i * COMPARE_PER_IMAGE, (i + 1) * COMPARE_PER_IMAGE)
        .map((p) => ({ ...p, units: 1 }));
      return {
        ...data,
        products,
        units: products.length,
        combined: products[0].schedule,
        years: buildYearlySummary(products[0].schedule),
        salePoint: products[0].average,
      };
    }),
  );
}
