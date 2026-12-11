"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  contractLabel,
  withComboPercent,
  type ComboPromotion,
  type PriceListItem,
  type PriceListModel,
} from "@/lib/price-list";
import { decodeCart, encodeCart } from "@/lib/price-list-cart-link";
import { currentStart } from "./installment-timeline";
import { PriceListCart, type CartLine } from "./price-list-cart";
import { PriceListPicker } from "./price-list-picker";
import { CustomerBadge, CustomerChooser, type CustomerType } from "./customer-profile";
import { defaultPromo, PromoBar, type PromoSettings } from "./promo-bar";
import { describeItem, useActivityLog } from "./use-activity-log";
import { ConfirmDialog } from "./confirm-dialog";
import { InfographicDialog } from "./infographic/infographic-dialog";
import { buildInfographicData } from "./infographic/infographic-data";

type Meta = { source: string; version: string; period: string };

/**
 * Staff price page. The product's prices fill the screen; products are chosen
 * from a search dialog (search → categories → list) opened from the header.
 * @why Who the quote is for comes first; then, with no product yet, the picker.
 * @why Keep the order in the link: refresh, back/forward or a shared link brings the same quote back. `model`/`view` belonged to the old one-product page and are dropped.
 * @why ":" "," "!" are fine in a query string; leave them readable instead of %3A %2C %21.
 * @why Switch every unit of one cart card (not the split-off units) to another contract option.
 * @why A split-off unit picks its contract and joins the card of units with the same contract.
 */
export function PriceListBrowser({
  models,
  meta,
  initialModel,
  initialCustomer,
  initialCart,
  combos,
  today,
  accessCode,
}: {
  models: PriceListModel[];
  meta: Meta;
  initialModel?: string;
  initialCustomer?: CustomerType;
  /** `?cart=` from the link (see encodeCart), so a refresh or shared link keeps the cart. */
  initialCart?: string;
  combos: ComboPromotion[];
  today: string;
  /** Staff code used to open the page (shown in the customer dialog with a sign-out link). */
  accessCode?: string;
}) {
  const imageOf = (model: string) => models.find((m) => m.model === model)?.image ?? null;
  const [cart, setCart] = useState<CartLine[]>(() => {
    const units = initialCart
      ? decodeCart(
          initialCart,
          models.flatMap((m) => m.options),
        )
      : initialModel
        ? [firstOption(models, initialModel)].filter((item) => item !== undefined).map((item) => ({ item }))
        : [];
    return units.map((unit, i) => ({
      key: i + 1,
      item: unit.item,
      image: imageOf(unit.item.model),
      ...("detached" in unit && unit.detached ? { detached: true } : {}),
    }));
  });
  const nextKey = useRef(cart.length + 1);
  const [customer, setCustomer] = useState<CustomerType | null>(initialCustomer ?? null);
  const [chooserOpen, setChooserOpen] = useState(customer === null);
  const [pickerOpen, setPickerOpen] = useState(cart.length === 0 && customer !== null);
  const start = currentStart(today);
  const [promo, setPromo] = useState<PromoSettings>(defaultPromo);
  const [confirming, setConfirming] = useState<"clear" | "reset" | null>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const log = useActivityLog();
  const summary = (lines: CartLine[]) =>
    [...Map.groupBy(lines, (l) => l.item.id).values()].map((ls) => ({
      ...describeItem(ls[0].item),
      units: ls.length,
    }));
  const changePromo = (next: PromoSettings) => {
    log("promo", { item: next.item, combo: next.combo, comboPercent: next.comboPercent });
    setPromo(next);
  };
  const quotedCombos = useMemo(() => withComboPercent(combos, promo.comboPercent), [combos, promo.comboPercent]);
  const subscriptionUnits = cart.filter(
    (l) => l.item.saleType !== "Outright" && l.item.contractMonths,
  ).length;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (cart.length > 0) url.searchParams.set("cart", encodeCart(cart));
    else url.searchParams.delete("cart");
    url.searchParams.delete("model");
    url.searchParams.delete("view");
    url.search = url.searchParams.toString().replace(/%3A/gi, ":").replace(/%2C/gi, ",").replace(/%21/g, "!");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [cart]);

  const addToCart = (item: PriceListItem) => {
    log("add", describeItem(item));
    setCart((lines) => [...lines, { key: nextKey.current++, item, image: imageOf(item.model) }]);
  };
  const removeLast = (match: (l: CartLine) => boolean) =>
    setCart((lines) => {
      const index = lines.findLastIndex(match);
      if (index < 0) return lines;
      return lines.filter((_, i) => i !== index);
    });
  const removeItem = (id: string) => {
    const line = cart.findLast((l) => l.item.id === id);
    if (line) log("remove", describeItem(line.item));
    removeLast((l) => l.item.id === id);
  };
  const swapItem = (fromId: string, to: PriceListItem) => {
    const from = cart.find((l) => l.item.id === fromId)?.item;
    const onCard = (l: CartLine) => l.item.id === fromId && !l.detached;
    log("contract", {
      ...describeItem(to),
      from: from ? contractLabel(from) : null,
      units: cart.filter(onCard).length,
    });
    setCart((lines) => lines.map((l) => (onCard(l) ? { ...l, item: to } : l)));
  };
  const splitItem = (id: string) =>
    setCart((lines) => lines.map((l) => (l.item.id === id ? { ...l, detached: true } : l)));
  const mergeModel = (model: string) =>
    setCart((lines) => lines.map((l) => (l.item.model === model ? { ...l, detached: false } : l)));
  const swapLine = (key: number, to: PriceListItem) => {
    const from = cart.find((l) => l.key === key)?.item;
    log("contract", { ...describeItem(to), from: from ? contractLabel(from) : null, units: 1 });
    setCart((lines) => lines.map((l) => (l.key === key ? { ...l, item: to, detached: false } : l)));
  };
  const removeLine = (key: number) => {
    const line = cart.find((l) => l.key === key);
    if (line) log("remove", describeItem(line.item));
    removeLast((l) => l.key === key);
  };
  const optionsOf = (model: string) =>
    models.find((m) => m.model === model)?.options.filter((o) => o.saleType !== "Outright") ?? [];
  const clearCart = () => setConfirming("clear");
  const doClearCart = () => {
    log("clear", { units: cart.length, items: summary(cart) });
    setCart([]);
  };
  const resetAll = () => setConfirming("reset");
  const doResetAll = () => {
    log("reset", { customer, units: cart.length, items: summary(cart), promo });
    setCart([]);
    setCustomer(null);
    setPickerOpen(false);
    setChooserOpen(true);
    setPromo(defaultPromo);
    window.history.replaceState(null, "", window.location.pathname);
    window.scrollTo({ top: 0 });
  };
  const addModel = (model: string) => {
    const option = firstOption(models, model);
    if (option) addToCart(option);
  };
  const openCart = () => {
    log("cart", { units: cart.length, items: summary(cart), customer, promo });
    setPickerOpen(false);
    window.scrollTo({ top: 0 });
  };

  const chooseCustomer = (next: CustomerType) => {
    const first = customer === null;
    log("customer", { customer: next, previous: customer });
    setCustomer(next);
    setChooserOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set("customer", next);
    window.history.replaceState(null, "", url);
    if (first && cart.length === 0) setPickerOpen(true);
  };

  const select = (model: string) => {
    log("model", { model, category: models.find((m) => m.model === model)?.category });
    if (!cart.some((l) => l.item.model === model)) addModel(model);
    setPickerOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh bg-[hsl(36_25%_97%)]">
      <header className="sticky top-0 z-20 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
          <CustomerBadge customer={customer} onClick={() => setChooserOpen(true)} />
          <div className="hidden min-w-0 sm:block">
            <h1 className="truncate text-base font-bold">ราคา &amp; ตารางผ่อน</h1>
            <p className="truncate text-xs text-muted-foreground">โปร {meta.period}</p>
          </div>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-haspopup="dialog"
            className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-input bg-white px-3 text-left text-sm text-muted-foreground shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:ml-auto sm:max-w-md"
          >
            <Search className="size-4 shrink-0" />
            <span className="truncate">ค้นหาสินค้า / เพิ่มรุ่น</span>
            <span className="ml-auto shrink-0 text-xs font-semibold text-primary">
              {cart.length > 0 ? "เพิ่ม" : "ค้นหา"}
            </span>
          </button>
          <Button
            variant="outline"
            onClick={resetAll}
            disabled={cart.length === 0 && customer === null}
            className="h-11 shrink-0 px-3"
          >
            <RotateCcw />
            <span className="hidden sm:inline">ล้างทั้งหมด</span>
            <span className="sm:hidden">ล้าง</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl md:px-4 md:py-4">
        <div className="min-w-0 md:rounded-2xl md:border md:border-border md:bg-white">
          {cart.length > 0 && (
            <PromoBar
              combos={combos}
              today={today}
              period={meta.period}
              settings={promo}
              onChange={changePromo}
              customer={customer ?? "new"}
              units={subscriptionUnits}
              className="border-b border-border bg-white px-4 py-3 md:rounded-t-2xl md:px-6"
            />
          )}
          {cart.length > 0 ? (
            <PriceListCart
              lines={cart}
              combos={quotedCombos}
              today={today}
              start={start}
              wide
              promo={promo}
              customer={customer ?? "new"}
              onAdd={addToCart}
              onRemoveItem={removeItem}
              onAddMore={() => setPickerOpen(true)}
              onClear={clearCart}
              optionsOf={optionsOf}
              onSwap={swapItem}
              onSwapLine={swapLine}
              onRemoveLine={removeLine}
              onSplit={splitItem}
              onMerge={mergeModel}
              onViewSchedule={(item, units) => log("schedule", { ...describeItem(item), units })}
              onMakeImage={() => setImageOpen(true)}
            />
          ) : (
            <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 p-8 text-center">
              <p className="text-muted-foreground">เลือกสินค้าเพื่อดูราคาและตารางผ่อน (หลายเครื่องได้)</p>
              <Button onClick={() => setPickerOpen(true)} className="h-12 px-6">
                <Search /> ค้นหาสินค้า
              </Button>
              <p className="text-xs text-muted-foreground">
                โปร {meta.period} · {meta.source}
              </p>
            </div>
          )}
        </div>
      </main>

      <PriceListPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        models={models}
        onSelect={select}
        lines={cart}
        countOf={(model) => cart.filter((l) => l.item.model === model).length}
        onAdd={addModel}
        onRemoveModel={(model) => {
          const line = cart.findLast((l) => l.item.model === model);
          if (line) log("remove", describeItem(line.item));
          removeLast((l) => l.item.model === model);
        }}
        onAddItem={addToCart}
        onRemoveItem={removeItem}
        onOpenCart={openCart}
        onClear={clearCart}
      />

      <InfographicDialog
        open={imageOpen}
        onOpenChange={setImageOpen}
        data={
          imageOpen
            ? buildInfographicData({
                lines: cart,
                combos: quotedCombos,
                customer: customer ?? "new",
                today,
                promo,
                period: meta.period,
              })
            : null
        }
        onExport={(detail) => log("export", { ...detail, units: cart.length, items: summary(cart) })}
      />

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={
          confirming === "reset" ? "ล้างทั้งหมด เริ่มลูกค้ารายใหม่?" : `ล้างรายการ ${cart.length} เครื่อง?`
        }
        confirmLabel={confirming === "reset" ? "ล้างทั้งหมด" : "ล้างรายการ"}
        onConfirm={confirming === "reset" ? doResetAll : doClearCart}
      >
        {confirming === "reset" ? (
          <p>
            ประเภทลูกค้า สินค้าที่เปิดอยู่ และรายการที่เลือก
            {cart.length > 0 && ` (${cart.length} เครื่อง)`} จะถูกล้าง แล้วเริ่มเลือกลูกค้ารายใหม่
          </p>
        ) : (
          <p>ประเภทลูกค้ายังอยู่ เลือกสินค้าใหม่ต่อได้เลย</p>
        )}
      </ConfirmDialog>

      <CustomerChooser
        open={chooserOpen}
        customer={customer}
        onChoose={chooseCustomer}
        onOpenChange={setChooserOpen}
        accessCode={accessCode}
      />
    </div>
  );
}

/** The option a product starts with in the order: its first Subscription contract. */
function firstOption(models: PriceListModel[], model: string): PriceListItem | undefined {
  const entry = models.find((m) => m.model === model);
  return entry?.options.find((o) => o.saleType !== "Outright") ?? entry?.options[0];
}
