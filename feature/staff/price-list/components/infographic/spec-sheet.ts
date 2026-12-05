import sheet from "./spec-sheet.json";

/**
 * Extra specs per price-list model, collected from the official LG Thailand product pages
 * (each entry keeps the page it came from). The price list itself only carries size/capacity,
 * so the compare image offers these as optional rows the staff can tick.
 */
type SheetEntry = { source: string; specs: Record<string, string> };
const entries = sheet as Record<string, SheetEntry>;

/** Row ids of extra specs in the compare table: "sheet:<label>". */
export const SHEET_PREFIX = "sheet:";

/** Extra specs for one model ({} when the sheet has none). */
export function sheetSpecs(model: string): Record<string, string> {
  return entries[model]?.specs ?? {};
}

/** Labels any of these models has, in the sheet's order (first model that has a label wins its place). */
export function sheetLabels(models: string[]): string[] {
  const labels: string[] = [];
  for (const model of models) {
    for (const label of Object.keys(sheetSpecs(model))) if (!labels.includes(label)) labels.push(label);
  }
  return labels;
}
