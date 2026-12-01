import { describe, expect, it } from "vitest";
import { getPriceList } from "./price-list";
import { decodeCart, encodeCart } from "./price-list-cart-link";

const items = getPriceList().items.filter((i) => i.saleType !== "Outright");
const filter = items.filter((i) => i.model === "WD110MN.ABGPLMT");
const [a, b] = filter;

describe("cart link", () => {
  it("round-trips units, counts and split-off units in order", () => {
    const units = [{ item: a }, { item: a }, { item: b, detached: true }, { item: a }];
    const value = encodeCart(units);
    expect(value).toBe(`${value.split(",")[0]},${value.split(",")[1]},${value.split(",")[2]}`);
    expect(value.split(",")[0]).toMatch(/\*2$/);
    expect(value.split(",")[1]).toMatch(/!$/);
    expect(decodeCart(value, items).map((u) => [u.item.id, !!u.detached])).toEqual(
      units.map((u) => [u.item.id, !!u.detached]),
    );
  });

  it("does not use row ids, which change every monthly import", () => {
    expect(encodeCart([{ item: a }])).not.toContain(a.id);
    const renumbered = items.map((i) => ({ ...i, id: `x-${i.id}` }));
    expect(decodeCart(encodeCart([{ item: a }]), renumbered)[0].item.model).toBe(a.model);
  });

  it("keeps the contract when only the service round changed; drops what is no longer sold", () => {
    const value = encodeCart([{ item: a }]).replace(/:\d+$/, ":99");
    expect(decodeCart(value, items)[0].item.contract).toBe(a.contract);
    expect(decodeCart("NOPE:5Y_VISIT:6,garbage", items)).toEqual([]);
  });

  it("caps one entry at 20 units", () => {
    expect(decodeCart(`${encodeCart([{ item: a }])}*500`, items)).toHaveLength(20);
  });
});
