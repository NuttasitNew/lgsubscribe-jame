import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PriceListCart } from "@/feature/staff/price-list/components/price-list-cart";
import { getPriceList } from "@/lib/price-list";

const noop = vi.fn();

describe("cart card promotion line", () => {
  it.each([
    ["5Y_SELF", "โปร: ลด 50% 9 เดือน (รอบบิลที่ 1-9)"],
    ["7Y_SELF", "โปร: ลด 50% 12 เดือน (รอบบิลที่ 1-12)"],
  ])("shows the promo on the water purifier %s plan", (contract, text) => {
    const item = getPriceList().items.find(
      (i) => i.model === "WD516AN / WD518AN" && i.contract.toUpperCase() === contract,
    )!;
    render(
      <PriceListCart
        lines={[{ key: 1, item, image: null }]}
        combos={[]}
        today="2027-01-01"
        start={{ month: 1, year: 2027 }}
        wide={false}
        promo={{ item: true, combo: true } as never}
        customer="new"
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
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
