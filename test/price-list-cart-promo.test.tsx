import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PriceListCart } from "@/feature/staff/price-list/components/price-list-cart";
import { getPriceList, type ComboPromotion, type PriceListItem } from "@/lib/price-list";

const noop = vi.fn();

function renderCart(
  item: PriceListItem,
  combos: ComboPromotion[],
  customer: ComboPromotion["customer"] = "new",
) {
  render(
    <PriceListCart
      lines={[{ key: 1, item, image: null }]}
      combos={combos}
      today="2027-01-01"
      start={{ month: 1, year: 2027 }}
      wide={false}
      promo={{ item: true, combo: true } as never}
      customer={customer}
      onAdd={noop}
      onRemoveItem={noop}
      onAddMore={noop}
      onClear={noop}
      optionsOf={() => [item]}
      onSwap={noop}
      onSwapLine={noop}
      onRemoveLine={noop}
      onSplit={noop}
      onMerge={noop}
    />,
  );
}

describe("cart card promotion line", () => {
  it.each([
    ["5Y_SELF", "โปร: ลด 50% 9 เดือน (รอบบิลที่ 1-9)"],
    ["7Y_SELF", "โปร: ลด 50% 12 เดือน (รอบบิลที่ 1-12)"],
  ])("shows the promo on the water purifier %s plan", (contract, text) => {
    const item = getPriceList().items.find(
      (i) => i.model === "WD516AN / WD518AN" && i.contract.toUpperCase() === contract,
    )!;
    renderCart(item, []);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

describe("combo discount box", () => {
  it("states only who qualifies and the campaign name", () => {
    const item = getPriceList().items[0];
    const combo: ComboPromotion = {
      name: "COMBO_ADD",
      page: 45,
      customer: "existing",
      minUnits: 1,
      percent: 15,
      from: "2027-01-01",
      to: "2027-01-31",
      source: "campaign",
      label: "Happy Subscribe Day",
    };
    renderCart(item, [combo], "existing");
    expect(
      screen.getByText(
        "ลูกค้าเดิม: ซื้อเพิ่มตั้งแต่ 1 เครื่องขึ้นไป (เลือกสัญญาเดิมใน OSMS ด้วย) · Happy Subscribe Day",
      ),
    ).toBeInTheDocument();
  });
});
