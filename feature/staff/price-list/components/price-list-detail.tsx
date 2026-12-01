"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { InstallmentTimeline } from "./installment-timeline";
import {
  buildYearlySummary,
  formatBaht,
  periodLabel,
  salePointOf,
  type InstallmentSchedule,
  type PriceListItem,
} from "@/lib/price-list";

type Start = { month: number; year: number };

export function Segmented({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-flow-col gap-1 rounded-xl bg-muted p-1">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            "h-10 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors",
            value === it.value
              ? "bg-white text-primary shadow ring-1 ring-primary/40"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** The model's promotion lines from the price list (e.g. "ราคา 99.- (รอบบิลที่ 1-9)"). */
export function Promotions({ item }: { item: PriceListItem }) {
  if (item.promotion.length === 0) return null;
  return (
    <div className="rounded-xl bg-primary/5 p-3">
      <p className="text-xs font-semibold text-primary">โปรโมชัน</p>
      <ul className="mt-1 space-y-0.5 text-sm">
        {item.promotion.map((p, i) => (
          <li key={i}>• {p}</li>
        ))}
      </ul>
    </div>
  );
}

/** Where the numbers come from: price-list page, policy code and payment terms. */
export function SourceNote({ item }: { item: PriceListItem }) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      อ้างอิง Price list หน้า {item.page}
      {item.policy && (
        <>
          {" "}
          · Policy <span className="break-all font-mono">{item.policy}</span>
        </>
      )}
      {item.paymentTerms && <> · {item.paymentTerms}</>}
    </p>
  );
}

export function ProductImage({
  src,
  alt,
  className,
  sizes = "96px",
}: {
  src: string | null;
  alt: string;
  className?: string;
  /** Rendered width hint for next/image. */
  sizes?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white",
        className,
      )}
    >
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} className="object-contain p-1" />
      ) : (
        <ImageOff className="size-5 text-muted-foreground/60" aria-hidden />
      )}
    </div>
  );
}

/** Right-hand panel: month boxes (overview) or the installment table, switchable. */
export function ScheduleView({
  schedule,
  regularMonthly,
  wide,
  start,
  note,
}: {
  schedule: InstallmentSchedule;
  regularMonthly?: number;
  wide: boolean;
  start: Start;
  note?: ReactNode;
}) {
  const [mode, setMode] = useState<"overview" | "table">("overview");
  const [view, setView] = useState<"y" | "r" | "m">("y");
  const monthly = view === "m";
  const yearly = view === "y";

  return (
    <div className={cn("space-y-4", wide && "lg:sticky lg:top-20")}>
      <Segmented
        label="รูปแบบการแสดง"
        value={mode}
        onChange={(v) => setMode(v as typeof mode)}
        items={[
          { value: "overview", label: "ภาพรวม (กล่องรายเดือน)" },
          { value: "table", label: "ตาราง" },
        ]}
      />
      {mode === "overview" ? (
        <InstallmentTimeline schedule={schedule} regularMonthly={regularMonthly} start={start} />
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-semibold">ตารางผ่อน</h3>
            <Segmented
              label="รูปแบบตาราง"
              value={view}
              onChange={(v) => setView(v as typeof view)}
              items={[
                { value: "y", label: "รายปี" },
                { value: "r", label: "ตามช่วง" },
                { value: "m", label: "รายเดือน" },
              ]}
            />
          </div>
          <div className="overflow-hidden rounded-xl border border-border">
            <table className={cn("w-full tabular-nums", wide ? "text-base" : "text-sm")}>
              <thead className="bg-secondary text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">
                    {yearly ? "ปีที่" : monthly ? "งวดที่" : "รอบบิล"}
                  </th>
                  <th className="px-3 py-2 text-right font-medium">ต่อเดือน</th>
                  {!monthly && (
                    <th className="px-3 py-2 text-right font-medium">{yearly ? "รวมทั้งปี" : "รวม"}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-white">
                {schedule.advancePayment > 0 && (
                  <tr className="bg-amber-50/60">
                    <td className="px-3 py-2.5">
                      เงินล่วงหน้า
                      <span className="block text-xs text-muted-foreground">จ่ายวันทำสัญญา</span>
                    </td>
                    <td className="px-3 py-2.5 text-right">—</td>
                    {!monthly && (
                      <td className="px-3 py-2.5 text-right font-semibold">
                        ฿{formatBaht(schedule.advancePayment)}
                      </td>
                    )}
                  </tr>
                )}
                {yearly
                  ? buildYearlySummary(schedule).map((y) => (
                      <tr
                        key={y.year}
                        className={y.parts.some((p) => p.isPromotion) ? "bg-primary/[0.03]" : undefined}
                      >
                        <td className="px-3 py-2.5 align-top">
                          <span className="font-semibold">ปีที่ {y.year}</span>
                          <span className="block text-xs text-muted-foreground">
                            งวด {y.from}–{y.to}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right align-top">
                          {y.parts.map((p, i) => (
                            <span
                              key={i}
                              className={cn("block text-base", p.isPromotion && "font-semibold text-primary")}
                            >
                              ฿{formatBaht(p.amount)}
                              {y.parts.length > 1 && (
                                <span className="ml-1 text-xs font-normal text-muted-foreground">
                                  × {p.months} ด.
                                </span>
                              )}
                            </span>
                          ))}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top font-medium">
                          ฿{formatBaht(y.total)}
                        </td>
                      </tr>
                    ))
                  : monthly
                    ? schedule.rows.flatMap((row) =>
                        Array.from({ length: row.months }, (_, i) => (
                          <tr
                            key={row.from + i}
                            className={row.isPromotion ? "bg-primary/[0.03]" : undefined}
                          >
                            <td className="px-3 py-2">{row.from + i}</td>
                            <td
                              className={cn(
                                "px-3 py-2 text-right",
                                row.isPromotion && "font-semibold text-primary",
                              )}
                            >
                              ฿{formatBaht(row.amount)}
                            </td>
                          </tr>
                        )),
                      )
                    : schedule.rows.map((row) => (
                        <tr key={row.from} className={row.isPromotion ? "bg-primary/[0.03]" : undefined}>
                          <td className="px-3 py-2.5">
                            {row.from === row.to ? `งวดที่ ${row.from}` : `งวดที่ ${row.from}–${row.to}`}
                            <span className="block text-xs text-muted-foreground">
                              {row.months} เดือน{row.isPromotion ? " · ราคาโปร" : ""}
                            </span>
                          </td>
                          <td
                            className={cn(
                              "px-3 py-2.5 text-right text-base",
                              row.isPromotion && "font-semibold text-primary",
                            )}
                          >
                            ฿{formatBaht(row.amount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-muted-foreground">
                            ฿{formatBaht(row.subtotal)}
                          </td>
                        </tr>
                      ))}
              </tbody>
              <tfoot className="border-t border-border bg-secondary/60">
                <tr>
                  <td className="px-3 py-2.5 font-semibold">รวมตลอดสัญญา</td>
                  <td colSpan={monthly ? 1 : 2} className="px-3 py-2.5 text-right text-base font-bold">
                    ฿{formatBaht(schedule.total)}
                  </td>
                </tr>
                {(schedule.periods ?? [null]).map((p) => (
                  <tr key={p?.from ?? 0}>
                    <td className="px-3 pb-2.5 text-xs text-muted-foreground">
                      เฉลี่ยต่อเดือน{p ? ` ${periodLabel(p)}` : ""}
                    </td>
                    <td
                      colSpan={monthly ? 1 : 2}
                      className="px-3 pb-2.5 text-right text-sm font-semibold text-primary"
                    >
                      ฿{formatBaht(p ? p.average : salePointOf(schedule))}
                    </td>
                  </tr>
                ))}
                {schedule.savings > 0 && (
                  <tr>
                    <td className="px-3 pb-2.5 text-xs text-muted-foreground">
                      เทียบราคาปกติ ฿{formatBaht(schedule.regularTotal)}
                    </td>
                    <td
                      colSpan={monthly ? 1 : 2}
                      className="px-3 pb-2.5 text-right text-xs font-semibold text-green-700"
                    >
                      ประหยัด ฿{formatBaht(schedule.savings)}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {note}
    </div>
  );
}
