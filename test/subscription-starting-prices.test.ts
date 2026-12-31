import { describe, expect, it } from "vitest";
import { catalogProducts } from "@/lib/catalog-products";
import {
  getSubscriptionFirstBillPrice,
  getSubscriptionStartingPrice,
  lowestMonthlyPrice,
  subscriptionStartingPrices,
} from "@/lib/subscription-starting-prices";

/**
 * @why Withdrawn or paused models: no exact price and no category given → null.
 */
describe("subscription starting prices", () => {
  it("uses the regular monthly price from the January price list", () => {
    expect(getSubscriptionStartingPrice("WD516AN")).toBe(549);
    expect(getSubscriptionStartingPrice("WD518AN")).toBe(549);
    expect(getSubscriptionStartingPrice("SAQ13A")).toBe(949);
    expect(getSubscriptionStartingPrice("AS10GDBY0")).toBe(1049);
    expect(getSubscriptionStartingPrice("STAGE301")).toBe(249);
    expect(getSubscriptionStartingPrice("FV1413S2BA")).toBe(649);
    expect(getSubscriptionStartingPrice("GRAB")).toBeNull();
    expect(getSubscriptionStartingPrice("DFC533FV")).toBeNull();
    expect(getSubscriptionStartingPrice("ZT1Q12GULA1")).toBe(1699);
    expect(getSubscriptionStartingPrice("ZTRQ48GYLA1")).toBeNull();
    expect(getSubscriptionStartingPrice("RV10VHP2B")).toBeNull();
    expect(getSubscriptionStartingPrice("TX2726ST5J")).toBe(649);
    expect(getSubscriptionStartingPrice("OLED83C6PSA")).toBe(2899);
    expect(getSubscriptionStartingPrice("32U889.GRAB")).toBeNull();
  });

  it("copies those starting prices onto matching catalog cards", () => {
    for (const [model, price] of Object.entries(subscriptionStartingPrices)) {
      const product = catalogProducts.find((item) => item.model === model);
      if (!product) continue;
      expect(product.monthlyPrice).toBe(price);
    }
  });

  it("returns no price for a model that is not on sale", () => {
    expect(getSubscriptionStartingPrice("UNKNOWN-SKU")).toBeNull();
    expect(getSubscriptionStartingPrice("SIQ11B")).toBeNull();
    expect(getSubscriptionStartingPrice("SAQ24B")).toBeNull();
  });

  it("shows a first month only where the plan discounts it without money up front", () => {
    expect(getSubscriptionFirstBillPrice("SAQ11A")).toBe(449);
    expect(getSubscriptionFirstBillPrice("WD516AN")).toBe(274);
    expect(getSubscriptionFirstBillPrice("GC-J257SQZW")).toBeNull();
    expect(getSubscriptionFirstBillPrice("OLED55C6PSA")).toBeNull();
    expect(lowestMonthlyPrice).toBe(199);
  });

  it("gives every catalog card a starting monthly price", () => {
    const missing = catalogProducts
      .filter((product) => product.monthlyPrice === null)
      .map((product) => product.model);
    expect(missing).toEqual([]);
  });
});
