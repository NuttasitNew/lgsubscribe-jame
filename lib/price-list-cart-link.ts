import type { PriceListItem } from "./price-list";

/** One unit in the staff cart, as kept in the page link (`?cart=`). */
export type CartUnit = { item: PriceListItem; detached?: boolean };

const cycleOf = (item: PriceListItem) => item.serviceCycle.match(/\d+/)?.[0] ?? "0";

/**
 * A contract option by model + contract + service round, e.g. `WD110MN.ABGPLMT:5Y_VISIT:6`.
 * Row ids (`4-7`) are renumbered by every monthly import, so a saved link would point elsewhere.
 */
function tokenOf(item: PriceListItem): string {
  return `${item.model}:${item.contract.toUpperCase()}:${cycleOf(item)}`;
}

/**
 * Cart → link value: units in order, runs of the same option written once with `*count`,
 * split-off units ("แยกสัญญา") marked `!`. E.g. `WD110MN.ABGPLMT:5Y_VISIT:6*2,WD110MN.ABGPLMT:7Y_VISIT:6!`.
 */
export function encodeCart(units: CartUnit[]): string {
  const runs: { token: string; detached: boolean; count: number }[] = [];
  for (const unit of units) {
    const token = tokenOf(unit.item);
    const detached = !!unit.detached;
    const last = runs.at(-1);
    if (last && last.token === token && last.detached === detached) last.count += 1;
    else runs.push({ token, detached, count: 1 });
  }
  return runs.map((r) => `${r.token}${r.detached ? "!" : ""}${r.count > 1 ? `*${r.count}` : ""}`).join(",");
}

/** Most units one link entry can bring back, so a mistyped link cannot flood the cart. */
const MAX_UNITS = 20;

/**
 * Link value → cart. Options no longer sold are dropped; if only the service round changed
 * (e.g. 12 → 6 months in a new price list) the same model + contract is used.
 */
export function decodeCart(value: string, items: PriceListItem[]): CartUnit[] {
  const units: CartUnit[] = [];
  for (const entry of value.split(",")) {
    const match = entry.match(/^(.+):([^:]+):(\d+)(!)?(?:\*(\d+))?$/);
    if (!match) continue;
    const [, model, contract, cycle, bang, times] = match;
    const same = items.filter(
      (i) => i.saleType !== "Outright" && i.model === model && i.contract.toUpperCase() === contract,
    );
    const item = same.find((i) => cycleOf(i) === cycle) ?? same[0];
    if (!item) continue;
    const count = Math.min(Math.max(Number(times ?? 1), 1), MAX_UNITS);
    for (let k = 0; k < count; k++) units.push(bang ? { item, detached: true } : { item });
  }
  return units;
}
