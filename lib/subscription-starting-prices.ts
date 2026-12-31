import { subscriptionCampaignProducts } from "@/lib/subscription-campaign";

/** Catalog aliases whose public model label intentionally differs from the price-list SKU. */
const campaignModelAliases: Record<string, string> = {
  QNED80B: "55QNED80BSA.ATM",
  "32U889SA": "32U889SA-W.ATM",
  GRAB: "LG xboom Grab",
  BOUNCE: "LG xboom Bounce",
  STAGE301: "LG xboom STAGE301",
  STAGE501: "LG xboom STAGE501",
};

function normalizedCampaignKey(value: string): string {
  let normalized = value.trim().toUpperCase();
  normalized = normalized.replace(/^LG\s+XBOOM\s+/, "");
  normalized = normalized.replace(/^(?:GC|GN|GV)-/, "");
  const [base, suffix] = normalized.split(".", 2);
  if (suffix && !["S30A", "S80TY", "GRAB"].includes(suffix)) normalized = base;
  return normalized.replace(/[^A-Z0-9]/g, "");
}

function findCampaignProduct(model: string) {
  if (model === "WD516AN" || model === "WD518AN") {
    return subscriptionCampaignProducts.find((product) => product.model === "WD516AN / WD518AN");
  }

  const campaignModel = campaignModelAliases[model] ?? model;
  const key = normalizedCampaignKey(campaignModel);
  return subscriptionCampaignProducts.find((product) => normalizedCampaignKey(product.model) === key);
}

export const subscriptionStartingPrices = Object.fromEntries(
  subscriptionCampaignProducts.map((product) => [product.model, product.monthlyPrice]),
) as Readonly<Record<string, number>>;

/** Cheapest listed monthly fee, for "starting from" copy. */
export const lowestMonthlyPrice = Math.min(...subscriptionCampaignProducts.map((product) => product.monthlyPrice));

export function getSubscriptionStartingPrice(model: string): number | null {
  return findCampaignProduct(model)?.monthlyPrice ?? null;
}

/** Discounted first month from the price list; plans without one return null. */
export function getSubscriptionFirstBillPrice(model: string): number | null {
  return findCampaignProduct(model)?.firstBillPrice ?? null;
}

/** Unmatched, withdrawn and paused models must not fall back into the sales catalog. */
export function isCurrentSubscriptionModel(model: string): boolean {
  return findCampaignProduct(model) !== undefined;
}
