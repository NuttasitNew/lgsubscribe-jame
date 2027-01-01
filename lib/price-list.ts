import priceListData from "@/data/price-list/current.json";

/** One priced row of the monthly LG Subscribe price-list PDF (see scripts/import-price-list.py). */
export type PriceListItem = {
  id: string;
  page: number;
  category: string;
  saleType: "Subscription" | "Outright" | string;
  model: string;
  details: string[];
  contract: string;
  contractMonths: number | null;
  serviceCycle: string;
  /** Monthly fee for Subscription, one-time price for Outright. */
  regularPrice: number;
  advancePayment: number | null;
  advanceMonths: number | null;
  paymentTerms: string;
  promotion: string[];
  bills: { from: number; to: number; amount: number }[];
  promoPrice: number | null;
  discount: number | null;
  policy: string;
  /** Product photo cropped from the PDF (public path), if found. */
  image: string | null;
  controlStock: boolean;
  /** LG marks the model "Temporary Closed": still priced in the PDF but not for sale now. */
  temporarilyClosed: boolean;
};

/** Combo promotion: extra % off every Subscription bill when the order has enough units. */
export type ComboPromotion = {
  name: string;
  page: number;
  customer: "new" | "existing";
  /** New customer: units in this order; existing customer: units added on top of their contract. */
  minUnits: number;
  percent: number;
  /** YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  /** "pdf" = combo pages of the price list; "campaign" = current LG campaign (banner), entered by hand. */
  source?: "pdf" | "campaign";
  /** Short name staff see for a campaign combo, e.g. "Happy Subscribe Day". */
  label?: string;
};

export type PriceList = {
  source: string;
  version: string;
  period: string;
  importedAt: string;
  items: PriceListItem[];
  combos: ComboPromotion[];
};

export type PriceListModel = {
  model: string;
  category: string;
  details: string[];
  image: string | null;
  controlStock: boolean;
  /** LG marks the model "Temporary Closed": still priced in the PDF but not for sale now. */
  temporarilyClosed: boolean;
  /** Lowest first monthly bill across Subscription options, if any. */
  startingPrice: number | null;
  options: PriceListItem[];
};

export type ScheduleRow = {
  from: number;
  to: number;
  months: number;
  amount: number;
  subtotal: number;
  isPromotion: boolean;
  /** Part of this bill's reduction that pays back the advance payment (not a promotion). */
  advanceDeduction?: number;
};

export type InstallmentSchedule = {
  rows: ScheduleRow[];
  months: number;
  advancePayment: number;
  billsTotal: number;
  total: number;
  regularTotal: number;
  savings: number;
  /** Everything the customer pays (advance included) spread over the contract months. */
  averageMonthly: number;
  /** What the first bill collects: the advance alone when there is one (paid on contract day), else bill 1. */
  firstBill: number;
  /**
   * Bill 1 is collected in full and its combo discount moves to bill 2: a fixed promo price
   * ("ราคา 149.-"), or a 1-month advance ("1st Payment 1M") paid on contract day.
   */
  fixedFirstBill?: boolean;
  /**
   * Orders mixing contract lengths (e.g. 5 + 7 years): one average per stretch where the same
   * contracts are still running, since one average over the longest contract hides the drop.
   */
  periods?: SchedulePeriod[];
  /** Sale point of an order; read it with `salePointOf`. */
  salePoint?: number;
};

/**
 * Sale point: the rounded-down monthly average, and for an order each unit's rounded-down
 * whole-contract average added up — also when lengths are mixed (5-year 10 + 7-year 12 = 22).
 * Later stretches are not added: a unit's whole-contract average already covers its later bills.
 * So with mixed lengths it differs from the months 1–60 average the customer sees (938 vs 925).
 */
export function salePointOf(schedule: InstallmentSchedule): number {
  return schedule.salePoint ?? floorBaht(schedule.averageMonthly);
}

export type SchedulePeriod = {
  from: number;
  to: number;
  months: number;
  /** Bills in this stretch, plus every advance payment in the first one (paid on contract day). */
  total: number;
  /**
   * Per-unit averages (rounded down per unit) added up. First stretch: each unit's whole-contract
   * average, as on each product. Later stretches: each running unit's own bills there ÷ months.
   */
  average: number;
  /** Sum of the regular monthly fees of the contracts still running. */
  regularMonthly: number;
};

/** "เดือนที่ 1–60" (the last stretch ends at the longest contract's last bill). */
export function periodLabel({ from, to }: { from: number; to: number }): string {
  return from === to ? `เดือนที่ ${from}` : `เดือนที่ ${from}–${to}`;
}

export function getPriceList(): PriceList {
  return priceListData as PriceList;
}

/**
 * Bill-by-bill payments for a Subscription contract, as printed in the PDF:
 * promotional bill ranges first, any gap or remainder at the regular monthly fee.
 * Advance payment (TV/monitor/speaker) is paid on top and paid back by lower bills
 * ("partial deduction"), per the PDF worked example (p.59).
 * @why Round the bill down; the pay-back absorbs the satang so bill + pay-back stays the gross fee.
 * @why promo: false → regular fee everywhere, but the advance is still paid back.
 */
export function buildInstallmentSchedule(
  item: PriceListItem,
  { promo = true }: { promo?: boolean } = {},
): InstallmentSchedule | null {
  const months = item.contractMonths;
  if (item.saleType === "Outright" || !months) return null;

  const rows: ScheduleRow[] = [];
  const push = (from: number, to: number, amount: number, advanceDeduction = 0) => {
    if (to < from) return;
    const count = to - from + 1;
    const floored = floorBaht(amount);
    if (advanceDeduction) advanceDeduction = round2(advanceDeduction + amount - floored);
    amount = floored;
    rows.push({
      from,
      to,
      months: count,
      amount,
      subtotal: amount * count,
      isPromotion: amount < item.regularPrice,
      ...(advanceDeduction ? { advanceDeduction } : {}),
    });
  };

  let next = 1;
  const bills = [...item.bills].sort((a, b) => a.from - b.from);
  const deductions = advanceDeductions(item, bills);
  for (const [index, bill] of bills.entries()) {
    if (bill.from > months || bill.to < next) continue;
    const deduction = deductions.get(index) ?? 0;
    if (!promo && !deduction) continue;
    push(next, Math.min(bill.from, months + 1) - 1, item.regularPrice);
    const from = Math.max(bill.from, next);
    const to = Math.min(bill.to, months);
    push(from, to, promo ? bill.amount : round2(item.regularPrice - deduction), deduction);
    next = to + 1;
  }
  push(next, months, item.regularPrice);

  const schedule = finishSchedule(rows, item.advancePayment ?? 0, item.regularPrice * months);
  const first = bills[0];
  const fixedPromo = promo && first?.from === 1 && fixedPrices(item).includes(first.amount);
  if (fixedPromo || item.advanceMonths === 1) schedule.fixedFirstBill = true;
  return schedule;
}

/**
 * Which bill ranges pay back the advance: the last reduced ranges whose reductions add up to
 * the advance. Returns the per-bill deduction keyed by index in the sorted bills.
 * @invariant A range never pays back more than the advance left: the PDF prints half prices rounded either way (1,099 or 1,100 of 2,199), so the printed reduction can exceed advance ÷ bills by a baht.
 */
function advanceDeductions(item: PriceListItem, bills: PriceListItem["bills"]): Map<number, number> {
  const result = new Map<number, number>();
  let remaining = item.advancePayment ?? 0;
  for (let i = bills.length - 1; i >= 0 && remaining > 0; i--) {
    const bill = bills[i];
    const reduction = item.regularPrice - bill.amount;
    if (reduction <= 0) continue;
    const count = bill.to - bill.from + 1;
    const perBill = Math.min(reduction, round2(remaining / count));
    result.set(i, perBill);
    remaining = round2(remaining - perBill * count);
  }
  return result;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
/** Averages and satang prices staff quote are rounded down to whole baht, per unit (orders sum the rounded units). */
export const floorBaht = (value: number) => Math.floor(value + 1e-6);
/** Fixed promo prices printed as "ราคา 149.-" in the item's promotions. */
const fixedPrices = (item: PriceListItem) =>
  item.promotion.flatMap((p) =>
    [...p.matchAll(/ราคา\s*([\d,]+(?:\.\d+)?)\s*\.-/g)].map((m) => Number(m[1].replace(/,/g, ""))),
  );

function finishSchedule(
  rows: ScheduleRow[],
  advancePayment: number,
  regularTotal: number,
): InstallmentSchedule {
  const months = rows.reduce((sum, row) => sum + row.months, 0);
  const billsTotal = round2(rows.reduce((sum, row) => sum + row.subtotal, 0));
  const total = round2(billsTotal + advancePayment);
  return {
    rows,
    months,
    advancePayment,
    billsTotal,
    total,
    regularTotal,
    savings: Math.max(0, round2(regularTotal - total)),
    averageMonthly: months ? total / months : 0,
    firstBill: advancePayment > 0 ? advancePayment : (rows[0]?.amount ?? 0),
  };
}

/**
 * Combo discount, as in the PDF p.60 example: the % comes off the bill before any advance
 * pay-back, the discount is rounded to the nearest baht, then the pay-back is subtracted again:
 * bills 1–6 2,999 − 1,499 promo − 225 = 1,275 · bills 7–12 2,999 − 450 − 1,499 advance = 1,050.
 * A fixed first bill ("ราคา 149.-" or a 1-month advance) is collected as is and its discount comes off bill 2.
 * Advance payment itself is unchanged.
 * @why Nearest-baht discount is what LG's "Promotion Net Price" pages use (Jan PDF p.49-54: 849 − 127 = 722); rounding the bill down quotes less than the real bill.
 * @why A pay-back bill printed rounded down (1,099 + 1,099 of 2,199) still takes the % off the regular fee, as in the Jan PDF p.44 example: 1,869 − 1,099 = 770.
 */
export function applyComboDiscount(schedule: InstallmentSchedule, percent: number): InstallmentSchedule {
  if (!percent) return schedule;
  const bills = schedule.rows.flatMap((row) =>
    Array.from({ length: row.months }, (_, i) => ({ bill: row.from + i, row })),
  );
  let carry = 0;
  const rows: ScheduleRow[] = [];
  const regular = schedule.regularTotal / schedule.months;
  for (const { bill, row } of bills) {
    const deduction = row.advanceDeduction ?? 0;
    const before = deduction && regular - row.amount - deduction <= 1 ? regular : row.amount + deduction;
    let amount = floorBaht(before - Math.round((before * percent) / 100 + 1e-6)) - deduction;
    if (bill === 1 && schedule.fixedFirstBill) {
      carry = row.amount - amount;
      amount = row.amount;
    } else if (carry) {
      amount = Math.max(0, amount - carry);
      carry = 0;
    }
    const last = rows.at(-1);
    if (last && last.amount === amount && (last.advanceDeduction ?? 0) === deduction) {
      last.to = bill;
      last.months += 1;
      last.subtotal = amount * last.months;
    } else {
      rows.push({
        from: bill,
        to: bill,
        months: 1,
        amount,
        subtotal: amount,
        isPromotion: true,
        ...(deduction ? { advanceDeduction: deduction } : {}),
      });
    }
  }
  return {
    ...finishSchedule(rows, schedule.advancePayment, schedule.regularTotal),
    fixedFirstBill: schedule.fixedFirstBill,
  };
}

/** Sum of the bills from bill `from` to bill `to`. */
function billsBetween(rows: ScheduleRow[], from: number, to: number): number {
  return rows.reduce((sum, row) => {
    const overlap = Math.min(row.to, to) - Math.max(row.from, from) + 1;
    return overlap > 0 ? sum + row.amount * overlap : sum;
  }, 0);
}

/**
 * Month-by-month sum of several contracts (different lengths allowed), regrouped into rows.
 * @why Each unit still running averages its own bills in this stretch (its advance in the first), rounded down per unit, e.g. months 1–60 589 + 336. Not the whole-contract average: a 7-year unit's promo bills would be spread over months it has not reached.
 * @why Each contract's own first bill: its advance if it has one, else its bill 1.
 */

export function combineSchedules(
  parts: { schedule: InstallmentSchedule; regularPrice: number }[],
): InstallmentSchedule | null {
  if (parts.length === 0) return null;
  const months = Math.max(...parts.map((p) => p.schedule.months));
  const rows: ScheduleRow[] = [];
  for (let bill = 1; bill <= months; bill++) {
    let amount = 0;
    let regular = 0;
    for (const { schedule, regularPrice } of parts) {
      const row = schedule.rows.find((r) => r.from <= bill && bill <= r.to);
      if (!row) continue;
      amount += row.amount;
      regular += regularPrice;
    }
    amount = round2(amount);
    const isPromotion = amount < regular;
    const last = rows.at(-1);
    if (last && last.amount === amount && last.isPromotion === isPromotion) {
      last.to = bill;
      last.months += 1;
      last.subtotal = round2(last.subtotal + amount);
    } else {
      rows.push({ from: bill, to: bill, months: 1, amount, subtotal: amount, isPromotion });
    }
  }
  const advancePayment = round2(parts.reduce((sum, p) => sum + p.schedule.advancePayment, 0));
  const ends = [...new Set(parts.map((p) => p.schedule.months))].sort((a, b) => a - b);
  const periods =
    ends.length > 1
      ? ends.map((to, i): SchedulePeriod => {
          const from = i === 0 ? 1 : ends[i - 1] + 1;
          const count = to - from + 1;
          const bills = billsBetween(rows, from, to);
          const total = round2(bills + (i === 0 ? advancePayment : 0));
          const running = parts.filter((p) => p.schedule.months >= to);
          return {
            from,
            to,
            months: count,
            total,
            average: running.reduce(
              (sum, p) =>
                sum +
                floorBaht(
                  (billsBetween(p.schedule.rows, from, to) + (i === 0 ? p.schedule.advancePayment : 0)) /
                    count,
                ),
              0,
            ),
            regularMonthly: running.reduce((sum, p) => sum + p.regularPrice, 0),
          };
        })
      : undefined;
  return {
    ...finishSchedule(
      rows,
      advancePayment,
      parts.reduce((sum, p) => sum + p.schedule.regularTotal, 0),
    ),
    firstBill: round2(parts.reduce((sum, p) => sum + p.schedule.firstBill, 0)),
    ...(periods ? { periods } : {}),
    salePoint: parts.reduce((sum, p) => sum + floorBaht(p.schedule.averageMonthly), 0),
  };
}

/**
 * Combo rule for this customer type on this date, and whether the order qualifies.
 * Only Subscription units count (PDF p.63: combo is not for Outright).
 * @why Several may overlap (PDF combo + LG campaign): the larger discount wins, as LG does not stack them.
 * On a tie the campaign wins, so staff see the name on the customer's banner.
 */
export function findCombo(
  combos: ComboPromotion[],
  customer: ComboPromotion["customer"],
  subscriptionUnits: number,
  date: string,
): { combo: ComboPromotion | null; qualifies: boolean; unitsNeeded: number } {
  const combo =
    activeCombos(combos, date)
      .filter((c) => c.customer === customer)
      .sort(
        (a, b) =>
          b.percent - a.percent ||
          Number(b.source === "campaign") - Number(a.source === "campaign"),
      )[0] ?? null;
  if (!combo) return { combo, qualifies: false, unitsNeeded: 0 };
  const unitsNeeded = Math.max(0, combo.minUnits - subscriptionUnits);
  return { combo, qualifies: unitsNeeded === 0, unitsNeeded };
}

/** Combo discounts staff can pick on the price list instead of today's rule. */
export const comboPercentChoices = [5, 10, 15] as const;

/**
 * Same combo rules with the discount the staff member picked; null keeps each rule's own percent.
 * @invariant Only the percent changes: who qualifies (customer type, units, dates) still follows the rule.
 */
export function withComboPercent(combos: ComboPromotion[], percent: number | null): ComboPromotion[] {
  return percent === null ? combos : combos.map((c) => ({ ...c, percent }));
}

/** Combos running on this date (YYYY-MM-DD). */
export function activeCombos(combos: ComboPromotion[], date: string): ComboPromotion[] {
  return combos.filter((c) => c.from <= date && date <= c.to);
}

/** Today in Bangkok as YYYY-MM-DD. */
export function bangkokToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

export type YearSummary = {
  year: number;
  from: number;
  to: number;
  /** Distinct monthly amounts in bill order, e.g. [{amount:149, months:1},{amount:424, months:11}]. */
  parts: { amount: number; months: number; isPromotion: boolean }[];
  total: number;
};

/** Contract years (12 bills each) with what the customer pays per month in that year. */
export function buildYearlySummary(schedule: InstallmentSchedule): YearSummary[] {
  const years: YearSummary[] = [];
  for (let start = 1; start <= schedule.months; start += 12) {
    const end = Math.min(start + 11, schedule.months);
    const parts: YearSummary["parts"] = [];
    for (const row of schedule.rows) {
      const months = Math.min(row.to, end) - Math.max(row.from, start) + 1;
      if (months <= 0) continue;
      const last = parts.at(-1);
      if (last && last.amount === row.amount) last.months += months;
      else parts.push({ amount: row.amount, months, isPromotion: row.isPromotion });
    }
    years.push({
      year: years.length + 1,
      from: start,
      to: end,
      parts,
      total: parts.reduce((sum, p) => sum + p.amount * p.months, 0),
    });
  }
  return years;
}

/**
 * @invariant Rows of one model can carry different detail lines (Dec: WD516AN colours only on the Subscription row).
 */
export function groupByModel(items: PriceListItem[]): PriceListModel[] {
  const models = new Map<string, PriceListModel>();
  for (const item of items) {
    let entry = models.get(item.model);
    if (!entry) {
      entry = {
        model: item.model,
        category: item.category,
        details: [...item.details],
        image: item.image,
        controlStock: item.controlStock,
        temporarilyClosed: item.temporarilyClosed,
        startingPrice: null,
        options: [],
      };
      models.set(item.model, entry);
    }
    entry.options.push(item);
    for (const line of item.details) if (!entry.details.includes(line)) entry.details.push(line);
    entry.controlStock ||= item.controlStock;
    entry.temporarilyClosed ||= item.temporarilyClosed;
    entry.image ??= item.image;
    if (item.saleType !== "Outright") {
      const first = buildInstallmentSchedule(item)?.firstBill ?? item.regularPrice;
      entry.startingPrice = entry.startingPrice === null ? first : Math.min(entry.startingPrice, first);
    }
  }
  return [...models.values()];
}

/**
 * "5Y_Visit" → "5 ปี · Visit", "No Service / 5Y" → "5 ปี · No Service".
 * `cycle` adds the service round ("· ทุก 12 เดือน") — contracts that differ only by it look alike otherwise.
 */
export function contractLabel(item: PriceListItem, { cycle = false }: { cycle?: boolean } = {}): string {
  const years = item.contract.match(/(\d+)Y/)?.[1];
  const plan = /Visit/i.test(item.contract)
    ? "Visit"
    : /Self/i.test(item.contract)
      ? "Self"
      : /No\s*Service/i.test(item.contract) || item.serviceCycle === "No Service"
        ? "No Service"
        : "";
  const round = cycle ? serviceRound(item) : "";
  return [years ? `${years} ปี` : item.contract, plan, round].filter(Boolean).join(" · ");
}

/** "ทุกๆ 6เดือน" → "ทุก 6 เดือน"; "" for No Service. */
function serviceRound(item: PriceListItem): string {
  const months = item.serviceCycle.match(/(\d+)\s*เดือน/)?.[1];
  return months ? `ทุก ${months} เดือน` : "";
}

export function formatBaht(value: number): string {
  return value.toLocaleString("th-TH", { maximumFractionDigits: 2 });
}

/**
 * @why Everyday words staff type → words used in the PDF categories/details.
 */
const SEARCH_SYNONYMS: Record<string, string[]> = {
  แอร์: ["เครื่องปรับอากาศ"],
  air: ["เครื่องปรับอากาศ"],
  ทีวี: ["โทรทัศน์"],
  tv: ["โทรทัศน์"],
  ตู้เย็น: ["ตู้เย็น", "refrigerator"],
  ซักผ้า: ["ซัก"],
  อบผ้า: ["อบ"],
  กรองน้ำ: ["กรองน้ำ", "water"],
  ฟอกอากาศ: ["ฟอกอากาศ", "purifier"],
  ดูดฝุ่น: ["ดูดฝุ่น", "vacuum"],
  ล้างจาน: ["ล้างจาน", "dishwasher"],
  จอ: ["มอนิเตอร์", "โทรทัศน์", "monitor"],
  ลำโพง: ["ลำโพง", "xboom", "speaker"],
  ซาวด์บาร์: ["ซาวด์บาร์", "soundbar"],
  ผ่อน: ["subscription"],
  ซื้อขาด: ["outright"],
  ช่าง: ["visit"],
  ดูแลเอง: ["self"],
};

/** Lowercase and drop spaces/punctuation so "gv b25" finds "GV-B25FFGDB". */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().replace(/[\s\-_./()·,|:+]+/g, "");
}

function searchText(model: PriceListModel): string {
  const parts = [model.model, model.category, ...model.details];
  for (const o of model.options) {
    parts.push(o.saleType, o.contract, contractLabel(o), o.serviceCycle, o.policy, ...o.promotion);
    parts.push(String(o.regularPrice), ...o.bills.map((b) => String(b.amount)));
  }
  return normalizeSearch(parts.join(" "));
}

/**
 * Full-text search: every word in the query must appear somewhere in the model
 * (code, category, details, contracts, promotions, prices), synonyms allowed.
 * Results are ranked — model-code matches first, then category, then the rest.
 */
export function searchModels(models: PriceListModel[], query: string): PriceListModel[] {
  const words = query.trim().split(/\s+/).map(normalizeSearch).filter(Boolean);
  if (words.length === 0) return models;
  const scored: { model: PriceListModel; score: number; index: number }[] = [];
  models.forEach((model, index) => {
    const haystack = searchText(model);
    const code = normalizeSearch(model.model);
    const codes = [code, ...model.details.map(normalizeSearch)];
    const category = normalizeSearch(model.category);
    let score = 0;
    for (const word of words) {
      const variants = [word, ...(SEARCH_SYNONYMS[word] ?? []).map(normalizeSearch)];
      if (!variants.some((v) => haystack.includes(v))) return;
      if (code.startsWith(word)) score += 100;
      else if (codes.some((c) => c.includes(word))) score += 50;
      else if (variants.some((v) => category.includes(v))) score += 20;
      else score += 1;
    }
    scored.push({ model, score, index });
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((s) => s.model);
}
