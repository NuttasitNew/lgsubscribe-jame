import { specOrder } from "./product-specs";

/**
 * Rows of the compare table. Price rows and the promotion row are fixed ids; spec rows are the
 * built-in spec labels or "sheet:<label>" (see spec-sheet). The staff can hide and reorder all of them.
 */
export const PRICE_ROWS = {
  "price:start": "ผ่อนเริ่มต้น",
  "price:steps": "ค่าผ่อนแต่ละช่วง",
  "price:total": "รวมตลอดสัญญา",
  "price:saving": "ประหยัด",
  "price:regular": "ค่าบริการปกติ",
  "price:promo": "โปรโมชัน",
} as const;
export type PriceRow = keyof typeof PRICE_ROWS;

export const isPriceRow = (id: string): id is PriceRow => id in PRICE_ROWS;

/** The table as it was before any custom order: prices, built-in specs, then the promotion. */
export function defaultCompareRows(builtInSpecs: readonly string[] = specOrder): string[] {
  return [
    "price:start",
    "price:steps",
    "price:total",
    "price:saving",
    "price:regular",
    ...builtInSpecs,
    "price:promo",
  ];
}
