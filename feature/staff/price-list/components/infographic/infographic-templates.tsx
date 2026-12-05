/* eslint-disable @next/next/no-img-element -- plain <img> so html-to-image can inline the pictures */
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { formatBaht, type ScheduleRow } from "@/lib/price-list";
import { billRange, thaiLongDate, type InfographicData, type InfographicProduct } from "./infographic-data";
import { productSpecs, specLabelFor, type SpecLabel } from "./product-specs";
import { SHEET_PREFIX, sheetSpecs } from "./spec-sheet";
import { PRICE_ROWS, defaultCompareRows, isPriceRow, type PriceRow } from "./compare-rows";

/**
 * Downloadable images of an order. Each template renders at its real pixel size (1080 wide);
 * the dialog scales it down for the preview and html-to-image captures the unscaled node.
 * Colours are fixed hex values so the file looks the same wherever it is opened.
 */
/** "mobile": narrow single column, read in a chat on a phone · "desktop": wide, for a screen or print. */
export type Device = "mobile" | "desktop";

export type InfographicTemplate = {
  id: "poster" | "quote" | "story" | "web" | "compare";
  name: string;
  /** Where the image fits best. */
  use: string;
  size: string;
  width: number;
  /** Width in mobile mode, for templates whose layout changes with the device (else always `width`). */
  mobileWidth?: number;
  /** null = grows with the order (quote sheet). */
  height: number | null;
  Component: (props: { data: InfographicData; device: Device }) => ReactNode;
};

const RED = "#C8102E";
const RED_DARK = "#8E0B21";
const INK = "#1D1D1F";
const MUTED = "#6B6F76";
const LINE = "#E6E1DA";
const CREAM = "#FAF7F2";
const GREEN = "#15803D";
// Cheapest promo bills get the strongest red; regular-price bills stay grey.
const TONES = ["#C8102E", "#E2526A", "#F2A7B4", "#F6D58E"];
const REGULAR = "#D9D6D1";

const baht = (value: number) => `฿${formatBaht(value)}`;
/** "GC-X257CMEW.ATEPLMT" → "GC-X257CMEW" (the suffix is the colour/stock code; too long for a poster). */
const shortModel = (model: string) =>
  model
    .split(" / ")
    .map((m) => m.split(".")[0])
    .join(" / ");
const customerLabel = (c: InfographicData["customer"]) => (c === "new" ? "ลูกค้าใหม่" : "ลูกค้าเดิม");

function toneOf(rows: ScheduleRow[]) {
  const promo = [...new Set(rows.filter((r) => r.isPromotion).map((r) => r.amount))].sort((a, b) => a - b);
  return (row: ScheduleRow) =>
    row.isPromotion ? (TONES[Math.min(promo.indexOf(row.amount), TONES.length - 1)] ?? REGULAR) : REGULAR;
}

/** "5 ปี · Visit" for one product, "3 รายการ · 4 เครื่อง" for an order. */
function orderTitle(data: InfographicData) {
  if (data.products.length === 1) {
    const p = data.products[0];
    return p.units > 1 ? `${shortModel(p.model)} × ${p.units}` : shortModel(p.model);
  }
  return `ชุดสินค้า ${data.products.length} รายการ · ${data.units} เครื่อง`;
}

function Logo({ height = 56, onColor = false }: { height?: number; onColor?: boolean }) {
  const img = (
    <img
      src="/brand/lg-subscribe-logo-red.png"
      alt="LG Subscribe"
      style={{ height, width: "auto", display: "block" }}
    />
  );
  // On red/dark backgrounds the red logo sits on a white tag (the PNG is not a transparent mark).
  return onColor ? (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: height * 0.3,
        padding: `${height * 0.22}px ${height * 0.4}px`,
      }}
    >
      {img}
    </div>
  ) : (
    img
  );
}

function ProductPhoto({
  product,
  size,
  style,
}: {
  product: InfographicProduct;
  size: number;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.12,
        background: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flexShrink: 0,
        ...style,
      }}
    >
      {product.image ? (
        <img
          src={product.image}
          alt={product.model}
          style={{ width: "88%", height: "88%", objectFit: "contain" }}
        />
      ) : (
        <span style={{ fontSize: size * 0.1, color: MUTED }}>{product.category}</span>
      )}
    </div>
  );
}

function Fineprint({ data, dark = false }: { data: InfographicData; dark?: boolean }) {
  return (
    <div style={{ fontSize: 19, lineHeight: 1.5, color: dark ? "rgba(255,255,255,0.7)" : MUTED }}>
      ราคาโปรโมชัน {data.period}
      {data.comboPercent > 0 && ` · รวมส่วนลดคอมโบ ${data.comboPercent}% แล้ว`} · ข้อมูล ณ{" "}
      {thaiLongDate(data.today)} · เงื่อนไขเป็นไปตามที่บริษัทกำหนด
    </div>
  );
}

/**
 * Fills the space left between a fixed-size template's header and footer; when the order has
 * more products / price steps than fit, the content shrinks (centred) instead of being cut off.
 */
function FitBox({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    // The observer fires once on observe, then on every size change.
    const ro = new ResizeObserver(() => {
      const need = i.offsetHeight;
      const avail = o.clientHeight;
      setScale(need > avail && need > 0 ? avail / need : 1);
    });
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden", ...style }}>
      <div
        ref={inner}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          transform: `scale(${scale})`,
          transformOrigin: "top center",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/* ───────────────────────── 1. Poster (feed 4:5) ───────────────────────── */

function PosterTemplate({ data }: { data: InfographicData }) {
  const { combined } = data;
  const tone = toneOf(combined.rows);
  const startAmount = combined.rows[0]?.amount ?? 0;
  const shown = data.products.slice(0, 4);
  const more = data.products.length - shown.length;
  const legend = combined.rows;
  // Fewer price steps leave more room for the photos (FitBox shrinks the rest if it still overflows).
  const photo = (shown.length === 1 ? 440 : shown.length === 2 ? 320 : 230) - (legend.length > 3 ? 40 : 0);

  return (
    <div
      style={{
        width: 1080,
        height: 1350,
        background: CREAM,
        color: INK,
        display: "flex",
        flexDirection: "column",
        fontFamily: "inherit",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Red band behind the header and the top of the product card */}
      <div
        style={{
          position: "absolute",
          inset: "0 0 auto 0",
          height: 420,
          background: `linear-gradient(135deg, ${RED} 0%, ${RED_DARK} 100%)`,
        }}
      />
      {/* Header */}
      <div style={{ color: "#FFFFFF", padding: "40px 64px 24px", position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Logo height={44} onColor />
          <span
            style={{
              fontSize: 24,
              fontWeight: 700,
              background: "rgba(255,255,255,0.18)",
              padding: "8px 22px",
              borderRadius: 999,
            }}
          >
            {customerLabel(data.customer)}
            {data.comboPercent > 0 && ` · ลดเพิ่ม ${data.comboPercent}%`}
          </span>
        </div>
        <div style={{ marginTop: 34, fontSize: 30, opacity: 0.9 }}>{orderTitle(data)}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 6 }}>
          <span style={{ fontSize: 40, fontWeight: 600 }}>ผ่อนเริ่มต้น</span>
          <span style={{ fontSize: 132, fontWeight: 800, lineHeight: 1, letterSpacing: -2 }}>
            {baht(startAmount)}
          </span>
          <span style={{ fontSize: 40, fontWeight: 600 }}>/เดือน</span>
        </div>
      </div>

      <FitBox>
        {/* Products */}
        <div
          style={{
            margin: "0 64px",
            background: "#FFFFFF",
            borderRadius: 36,
            padding: 28,
            boxShadow: "0 18px 40px rgba(0,0,0,0.10)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 20,
            position: "relative",
          }}
        >
          {shown.map((p) => (
            <div key={p.model + p.contract} style={{ textAlign: "center", position: "relative" }}>
              <ProductPhoto product={p} size={photo} style={{ background: CREAM }} />
              {p.units > 1 && (
                <span
                  style={{
                    position: "absolute",
                    top: 10,
                    right: 10,
                    background: RED,
                    color: "#FFF",
                    fontWeight: 800,
                    fontSize: 24,
                    borderRadius: 999,
                    padding: "4px 14px",
                  }}
                >
                  ×{p.units}
                </span>
              )}
              {shown.length > 1 && (
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    marginTop: 8,
                    maxWidth: photo,
                    wordBreak: "break-all",
                  }}
                >
                  {shortModel(p.model)}
                </div>
              )}
            </div>
          ))}
          {more > 0 && <div style={{ fontSize: 34, fontWeight: 800, color: RED }}>+{more}</div>}
        </div>

        {/* Payment bar */}
        <div style={{ padding: "36px 64px 0" }}>
          <div style={{ fontSize: 26, fontWeight: 700, marginBottom: 14 }}>
            ค่าผ่อนแต่ละช่วง (ตลอดสัญญา {combined.months} เดือน)
          </div>
          <div style={{ display: "flex", height: 30, borderRadius: 15, overflow: "hidden" }}>
            {combined.rows.map((row) => (
              <div key={row.from} style={{ flex: row.months, background: tone(row) }} />
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${Math.min(legend.length, 3)}, 1fr)`,
              gap: "12px 20px",
              marginTop: 18,
            }}
          >
            {legend.map((row) => (
              <div key={row.from} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    background: tone(row),
                    marginTop: 10,
                    flexShrink: 0,
                  }}
                />
                <div>
                  <div
                    style={{
                      fontSize: 40,
                      fontWeight: 800,
                      color: row.isPromotion ? RED : INK,
                      lineHeight: 1.15,
                    }}
                  >
                    {baht(row.amount)}
                  </div>
                  <div style={{ fontSize: 21, color: MUTED }}>
                    {billRange(row.from, row.to)} · {row.months} เดือน
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* KPIs */}
        <div style={{ display: "flex", gap: 18, padding: "30px 64px 0" }}>
          {[
            { label: "เฉลี่ยต่อเดือน", value: baht(data.salePoint), color: INK },
            ...(combined.advancePayment > 0
              ? [{ label: "เงินล่วงหน้า (วันทำสัญญา)", value: baht(combined.advancePayment), color: INK }]
              : []),
            ...(combined.savings > 0
              ? [{ label: "ประหยัดตลอดสัญญา", value: baht(combined.savings), color: GREEN }]
              : []),
          ].map((kpi) => (
            <div
              key={kpi.label}
              style={{
                flex: 1,
                background: "#FFFFFF",
                borderRadius: 24,
                padding: "18px 24px",
                border: `2px solid ${LINE}`,
              }}
            >
              <div style={{ fontSize: 21, color: MUTED }}>{kpi.label}</div>
              <div style={{ fontSize: 44, fontWeight: 800, color: kpi.color }}>{kpi.value}</div>
            </div>
          ))}
        </div>
      </FitBox>

      <div style={{ padding: "20px 64px 40px", display: "flex", flexDirection: "column", gap: 14 }}>
        <Fineprint data={data} />
      </div>
    </div>
  );
}

/* ───────────────────────── 2. Quote sheet (A4) ───────────────────────── */

const cell: CSSProperties = { padding: "14px 18px", borderBottom: `1.5px solid ${LINE}` };

function QuoteTemplate({ data, device }: { data: InfographicData; device: Device }) {
  const { combined } = data;
  const m = device === "mobile";
  return (
    <div
      style={{
        width: m ? 720 : 1080,
        minHeight: m ? undefined : 1528,
        background: "#FFFFFF",
        color: INK,
        padding: m ? "36px 32px 32px" : "56px 64px 44px",
        display: "flex",
        flexDirection: "column",
        gap: 30,
        fontFamily: "inherit",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: m ? "column" : "row",
          justifyContent: "space-between",
          alignItems: m ? "stretch" : "flex-start",
          gap: m ? 20 : 0,
        }}
      >
        <div>
          <Logo height={m ? 44 : 56} />
          <div style={{ fontSize: m ? 38 : 46, fontWeight: 800, marginTop: 18 }}>ใบเสนอราคา & ตารางผ่อน</div>
          <div style={{ fontSize: 24, color: MUTED }}>
            {customerLabel(data.customer)} · {data.units} เครื่อง · {thaiLongDate(data.today)}
          </div>
        </div>
        <div
          style={{
            background: RED,
            color: "#FFF",
            borderRadius: 24,
            padding: "18px 28px",
            textAlign: m ? "left" : "right",
          }}
        >
          <div style={{ fontSize: 22, opacity: 0.9 }}>เฉลี่ยต่อเดือน</div>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1 }}>{baht(data.salePoint)}</div>
          {data.comboPercent > 0 && <div style={{ fontSize: 20 }}>รวมคอมโบ −{data.comboPercent}%</div>}
        </div>
      </div>

      {/* Products */}
      <div style={{ border: `1.5px solid ${LINE}`, borderRadius: 20, overflow: "hidden" }}>
        {data.products.map((p, i) => (
          <div
            key={p.model + p.contract}
            style={{
              display: "flex",
              flexWrap: m ? "wrap" : "nowrap",
              gap: m ? 16 : 22,
              alignItems: "center",
              padding: "16px 20px",
              borderTop: i ? `1.5px solid ${LINE}` : undefined,
            }}
          >
            <ProductPhoto product={p} size={m ? 110 : 130} style={{ background: CREAM }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 28, fontWeight: 800, wordBreak: "break-all" }}>{p.model}</div>
              <div style={{ fontSize: 21, color: MUTED }}>
                {p.category} · {p.contract}
              </div>
              {p.promotion.length > 0 && (
                <div style={{ fontSize: 20, color: RED, marginTop: 4 }}>โปร: {p.promotion.join(" · ")}</div>
              )}
            </div>
            <div
              style={{
                textAlign: m ? "left" : "right",
                fontSize: 21,
                color: MUTED,
                whiteSpace: "nowrap",
                width: m ? "100%" : undefined,
                paddingLeft: m ? 126 : 0,
              }}
            >
              <div>
                {p.units} เครื่อง · ปกติ {baht(p.regularPrice)}/ด.
              </div>
              <div style={{ fontSize: 30, fontWeight: 800, color: INK }}>
                เฉลี่ย {baht(p.average)}
                <span style={{ fontSize: 20, fontWeight: 500, color: MUTED }}>
                  /ด.{p.units > 1 ? " ต่อเครื่อง" : ""}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Schedule tables */}
      <div style={{ display: "grid", gridTemplateColumns: m ? "1fr" : "1fr 1fr", gap: 26 }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 800, marginBottom: 10 }}>ตามช่วงงวด</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 22 }}>
            <thead>
              <tr style={{ background: CREAM, color: MUTED, textAlign: "left" }}>
                <th style={{ ...cell, fontWeight: 600 }}>งวด</th>
                <th style={{ ...cell, fontWeight: 600, textAlign: "right" }}>ต่อเดือน</th>
              </tr>
            </thead>
            <tbody>
              {combined.advancePayment > 0 && (
                <tr>
                  <td style={cell}>เงินล่วงหน้า (วันทำสัญญา)</td>
                  <td style={{ ...cell, textAlign: "right", fontWeight: 700 }}>
                    {baht(combined.advancePayment)}
                  </td>
                </tr>
              )}
              {combined.rows.map((row) => (
                <tr key={row.from}>
                  <td style={cell}>
                    {billRange(row.from, row.to)}
                    <span style={{ color: MUTED, fontSize: 18 }}> ({row.months} ด.)</span>
                  </td>
                  <td
                    style={{
                      ...cell,
                      textAlign: "right",
                      fontWeight: 800,
                      color: row.isPromotion ? RED : INK,
                    }}
                  >
                    {baht(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div style={{ fontSize: 26, fontWeight: 800, marginBottom: 10 }}>รายปี</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 22 }}>
            <thead>
              <tr style={{ background: CREAM, color: MUTED, textAlign: "left" }}>
                <th style={{ ...cell, fontWeight: 600 }}>ปีที่</th>
                <th style={{ ...cell, fontWeight: 600, textAlign: "right" }}>รวมทั้งปี</th>
              </tr>
            </thead>
            <tbody>
              {data.years.map((y) => (
                <tr key={y.year}>
                  <td style={cell}>
                    ปีที่ {y.year}
                    <span style={{ color: MUTED, fontSize: 18 }}>
                      {" "}
                      (งวด {y.from}–{y.to})
                    </span>
                  </td>
                  <td style={{ ...cell, textAlign: "right", fontWeight: 700 }}>{baht(y.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Totals */}
      <div style={{ display: "flex", flexDirection: m ? "column" : "row", gap: 18 }}>
        <div style={{ flex: 1, background: CREAM, borderRadius: 20, padding: "18px 24px" }}>
          <div style={{ fontSize: 21, color: MUTED }}>รวมตลอดสัญญา ({combined.months} เดือน)</div>
          <div style={{ fontSize: 42, fontWeight: 800 }}>{baht(combined.total)}</div>
        </div>
        {combined.savings > 0 && (
          <div style={{ flex: 1, background: "#ECFDF3", borderRadius: 20, padding: "18px 24px" }}>
            <div style={{ fontSize: 21, color: MUTED }}>
              ประหยัดเทียบราคาปกติ {baht(combined.regularTotal)}
            </div>
            <div style={{ fontSize: 42, fontWeight: 800, color: GREEN }}>{baht(combined.savings)}</div>
          </div>
        )}
      </div>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
        <Fineprint data={data} />
      </div>
    </div>
  );
}

/* ───────────────────────── 3. Story timeline (9:16) ───────────────────────── */

function StoryTemplate({ data }: { data: InfographicData }) {
  const { combined } = data;
  const tone = toneOf(combined.rows);
  const rows = combined.rows;
  const shown = data.products.slice(0, 4);
  const more = data.products.length - shown.length;
  const photo = shown.length === 1 ? 520 : shown.length === 2 ? 380 : shown.length === 3 ? 280 : 210;

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        background: `linear-gradient(180deg, ${RED} 0%, ${RED_DARK} 46%, #2A0A10 100%)`,
        color: "#FFFFFF",
        padding: "80px 72px 64px",
        display: "flex",
        flexDirection: "column",
        fontFamily: "inherit",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Logo height={50} onColor />
        <span
          style={{
            fontSize: 26,
            fontWeight: 700,
            border: "2px solid rgba(255,255,255,0.6)",
            borderRadius: 999,
            padding: "8px 24px",
          }}
        >
          โปร {data.period}
        </span>
      </div>

      <FitBox style={{ marginTop: 56 }}>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 22 }}>
          {shown.map((p) => (
            <ProductPhoto key={p.model + p.contract} product={p} size={photo} style={{ borderRadius: 44 }} />
          ))}
          {more > 0 && <div style={{ fontSize: 44, fontWeight: 800 }}>+{more}</div>}
        </div>
        <div style={{ textAlign: "center", marginTop: 30 }}>
          <div style={{ fontSize: 40, fontWeight: 800, wordBreak: "break-all" }}>{orderTitle(data)}</div>
          <div style={{ fontSize: 28, opacity: 0.85 }}>
            {data.products.length === 1
              ? `${data.products[0].category} · ${data.products[0].contract}`
              : customerLabel(data.customer)}
            {data.comboPercent > 0 && ` · ลดคอมโบ ${data.comboPercent}%`}
          </div>
        </div>

        <div style={{ marginTop: 50, fontSize: 32, fontWeight: 700, opacity: 0.9 }}>
          จ่ายเท่าไหร่ เดือนไหน
        </div>
        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 0 }}>
          {rows.map((row, i) => (
            <div key={row.from} style={{ display: "flex", gap: 28, alignItems: "stretch" }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 40 }}>
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 999,
                    background: row.isPromotion ? "#FFFFFF" : "rgba(255,255,255,0.35)",
                    border: `6px solid ${tone(row)}`,
                    marginTop: 20,
                    flexShrink: 0,
                  }}
                />
                {i < rows.length - 1 && (
                  <span style={{ flex: 1, width: 4, background: "rgba(255,255,255,0.35)" }} />
                )}
              </div>
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "16px 0 26px",
                }}
              >
                <div>
                  <div style={{ fontSize: 34, fontWeight: 700 }}>{billRange(row.from, row.to)}</div>
                  <div style={{ fontSize: 24, opacity: 0.75 }}>
                    {row.months} เดือน{row.isPromotion ? " · ราคาโปร" : " · ราคาปกติ"}
                  </div>
                </div>
                <div style={{ fontSize: row.isPromotion ? 76 : 60, fontWeight: 800, lineHeight: 1 }}>
                  {baht(row.amount)}
                  <span style={{ fontSize: 26, fontWeight: 600, opacity: 0.8 }}>/ด.</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 18, marginTop: 20 }}>
          <div
            style={{ flex: 1, background: "rgba(255,255,255,0.12)", borderRadius: 28, padding: "22px 28px" }}
          >
            <div style={{ fontSize: 24, opacity: 0.8 }}>เฉลี่ยต่อเดือน</div>
            <div style={{ fontSize: 52, fontWeight: 800 }}>{baht(data.salePoint)}</div>
          </div>
          {combined.savings > 0 && (
            <div
              style={{ flex: 1, background: "#FFFFFF", color: INK, borderRadius: 28, padding: "22px 28px" }}
            >
              <div style={{ fontSize: 24, color: MUTED }}>ประหยัดตลอดสัญญา</div>
              <div style={{ fontSize: 52, fontWeight: 800, color: GREEN }}>{baht(combined.savings)}</div>
            </div>
          )}
        </div>
        {combined.advancePayment > 0 && (
          <div style={{ fontSize: 24, marginTop: 14, opacity: 0.85 }}>
            เงินล่วงหน้า {baht(combined.advancePayment)} ชำระวันทำสัญญา
          </div>
        )}
      </FitBox>

      <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 18 }}>
        <Fineprint data={data} dark />
      </div>
    </div>
  );
}

/* ───────────────────────── 4. Web look (like the price page) ───────────────────────── */

// Same tones as the month boxes on the price page (InstallmentTimeline).
const WEB_TONES = [
  { bg: RED, fg: "#FFFFFF", border: RED },
  { bg: "#FB7185", fg: "#FFFFFF", border: "#FB7185" },
  { bg: "#FECDD3", fg: "#881337", border: "#FECDD3" },
  { bg: "#FDE68A", fg: "#78350F", border: "#FDE68A" },
];
const WEB_REGULAR = { bg: "#FFFFFF", fg: MUTED, border: LINE };

function WebTemplate({ data, device }: { data: InfographicData; device: Device }) {
  const { combined } = data;
  const m = device === "mobile";
  // Phones: 6 boxes per line (each box names its bill), as on the price page on a phone.
  const perLine = m ? 6 : 12;
  const promoAmounts = [...new Set(combined.rows.filter((r) => r.isPromotion).map((r) => r.amount))].sort(
    (a, b) => a - b,
  );
  const tone = (amount: number, isPromotion: boolean) =>
    isPromotion
      ? (WEB_TONES[Math.min(promoAmounts.indexOf(amount), WEB_TONES.length - 1)] ?? WEB_REGULAR)
      : WEB_REGULAR;
  const months = combined.rows.flatMap((row) =>
    Array.from({ length: row.months }, (_, i) => ({
      bill: row.from + i,
      amount: row.amount,
      isPromotion: row.isPromotion,
    })),
  );
  const years = Array.from({ length: Math.ceil(months.length / 12) }, (_, y) =>
    months.slice(y * 12, y * 12 + 12),
  );
  const legend = [...Map.groupBy(combined.rows, (r) => `${r.amount}|${r.isPromotion}`).values()]
    .map((rows) => ({
      amount: rows[0].amount,
      isPromotion: rows[0].isPromotion,
      months: rows.reduce((sum, r) => sum + r.months, 0),
      ranges: rows.map((r) => (r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`)).join(", "),
    }))
    .sort((a, b) => a.amount - b.amount);
  const regularFirst = data.products.reduce((sum, p) => sum + p.regularPrice * p.units, 0);
  const card: CSSProperties = { background: "#FFFFFF", border: `2px solid ${LINE}`, borderRadius: 20 };

  return (
    <div
      style={{
        width: m ? 720 : 1080,
        background: "hsl(36 25% 97%)",
        color: INK,
        padding: m ? "32px 24px 28px" : "40px 48px 36px",
        display: "flex",
        flexDirection: "column",
        gap: 24,
        fontFamily: "inherit",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: m ? 14 : 20 }}>
        <Logo height={m ? 34 : 40} />
        <div style={{ flex: m ? "1 1 380px" : 1, minWidth: 0 }}>
          <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2 }}>ราคา & ตารางผ่อน</div>
          <div style={{ fontSize: 20, color: MUTED }}>
            {customerLabel(data.customer)} · โปร {data.period}
          </div>
        </div>
      </div>

      {/* Product cards, as in the cart */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {/* Combo badge sits beside the list title: still stands out, no row of its own. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ fontSize: 26, fontWeight: 800 }}>รายการที่เลือก ({data.units} เครื่อง)</div>
          {data.comboPercent > 0 && (
            <span
              style={{
                background: GREEN,
                color: "#FFF",
                fontWeight: 800,
                fontSize: 20,
                borderRadius: 999,
                padding: "5px 16px",
                whiteSpace: "nowrap",
              }}
            >
              คอมโบ −{data.comboPercent}% ทุกบิล
            </span>
          )}
        </div>
        {data.products.map((p) => (
          <div
            key={p.model + p.contract}
            style={{ ...card, display: "flex", gap: 22, padding: 16, alignItems: "center" }}
          >
            <ProductPhoto
              product={p}
              size={m ? 110 : 150}
              style={{ background: "#F4F1EC", borderRadius: 16 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 26, fontWeight: 700, wordBreak: "break-all" }}>{p.model}</div>
              <div style={{ fontSize: 20, color: MUTED }}>
                {p.category} · {p.contract}
                {m && ` · ${p.units} เครื่อง`}
              </div>
              <div style={{ fontSize: 21, marginTop: 6 }}>
                บิลแรก <b style={{ color: RED }}>{baht(p.firstBill)}</b>
                {p.schedule.advancePayment > 0 && <span style={{ color: "#92400E" }}> (เงินล่วงหน้า)</span>} ·
                เฉลี่ย {baht(p.average)}/ด.{p.units > 1 ? " ต่อเครื่อง" : ""}
              </div>
              {p.promotion.length > 0 && (
                <div style={{ fontSize: 19, color: RED, marginTop: 2 }}>โปร: {p.promotion.join(" · ")}</div>
              )}
            </div>
            {!m && <div style={{ fontSize: 22, color: MUTED, whiteSpace: "nowrap" }}>{p.units} เครื่อง</div>}
          </div>
        ))}
      </div>

      {/* Tiles */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: m ? "1fr 1fr" : combined.savings > 0 ? "1fr 1fr 1fr" : "1fr 1fr",
          gap: 12,
        }}
      >
        <div style={{ ...card, padding: "14px 20px" }}>
          <div style={{ fontSize: 19, color: MUTED }}>
            {combined.advancePayment > 0 ? "บิลแรกรวม (มีเงินล่วงหน้า)" : "บิลแรกรวม"}
          </div>
          <div style={{ fontSize: 36, fontWeight: 800, color: RED }}>{baht(combined.firstBill)}</div>
          {combined.advancePayment === 0 && regularFirst !== combined.firstBill && (
            <div style={{ fontSize: 18, color: MUTED }}>
              จาก <s>{baht(regularFirst)}</s>
            </div>
          )}
        </div>
        <div style={{ ...card, padding: "14px 20px" }}>
          <div style={{ fontSize: 19, color: MUTED }}>รวมตลอดสัญญา</div>
          <div style={{ fontSize: 36, fontWeight: 800 }}>{baht(combined.total)}</div>
          {combined.regularTotal > combined.total && (
            <div style={{ fontSize: 18, color: MUTED }}>
              จาก <s>{baht(combined.regularTotal)}</s>
            </div>
          )}
        </div>
        {combined.savings > 0 && (
          <div
            style={{
              ...card,
              padding: "14px 20px",
              background: "#ECFDF3",
              borderColor: "#BBF7D0",
              gridColumn: m ? "1 / -1" : undefined,
            }}
          >
            <div style={{ fontSize: 19, color: MUTED }}>ประหยัดตลอดสัญญา</div>
            <div style={{ fontSize: 36, fontWeight: 800, color: GREEN }}>{baht(combined.savings)}</div>
          </div>
        )}
      </div>

      {/* Month boxes */}
      <div style={{ ...card, padding: "20px 22px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>ภาพรวม (กล่องรายเดือน)</div>
        {combined.advancePayment > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 70, fontSize: 17, color: MUTED }}>ล่วงหน้า</span>
            <div
              style={{
                flex: 1,
                border: "2px solid #FCD34D",
                background: "#FFFBEB",
                color: "#78350F",
                borderRadius: 8,
                padding: "8px 12px",
                fontSize: 19,
                fontWeight: 700,
              }}
            >
              {baht(combined.advancePayment)} จ่ายวันทำสัญญา (บิลแรก)
            </div>
          </div>
        )}
        {!m && (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 70, fontSize: 16, color: MUTED }}>งวดที่</span>
            <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 6 }}>
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} style={{ textAlign: "center", fontSize: 16, color: MUTED }}>
                  {i + 1}
                </span>
              ))}
            </div>
          </div>
        )}
        {years.map((year, y) => (
          <div key={y} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 70, lineHeight: 1.15 }}>
              <span style={{ display: "block", fontSize: 19, fontWeight: 700 }}>ปี {y + 1}</span>
              <span style={{ display: "block", fontSize: 15, color: MUTED }}>
                {y * 12 + 1}–{y * 12 + year.length}
              </span>
            </span>
            <div style={{ flex: 1, display: "grid", gridTemplateColumns: `repeat(${perLine}, 1fr)`, gap: 6 }}>
              {year.map((box) => {
                const t = tone(box.amount, box.isPromotion);
                return (
                  <span
                    key={box.bill}
                    style={{
                      height: m ? 62 : 52,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 8,
                      border: `2px solid ${t.border}`,
                      background: t.bg,
                      color: t.fg,
                      fontSize: 18,
                      fontWeight: 700,
                      letterSpacing: -0.5,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {m && (
                      <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.75 }}>งวด {box.bill}</span>
                    )}
                    {formatBaht(box.amount)}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: m ? "1fr" : "1fr 1fr",
            gap: "8px 20px",
            marginTop: 8,
          }}
        >
          {legend.map((l) => {
            const t = tone(l.amount, l.isPromotion);
            return (
              <div
                key={`${l.amount}|${l.isPromotion}`}
                style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 19 }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    background: t.bg,
                    border: `2px solid ${t.border}`,
                    flexShrink: 0,
                  }}
                />
                <span>
                  <b style={{ color: l.isPromotion ? RED : INK }}>{baht(l.amount)}</b>
                  <span style={{ color: MUTED }}>
                    {" "}
                    × {l.months} เดือน · งวด {l.ranges}
                    {l.isPromotion ? "" : " (ราคาปกติ)"}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <div
          style={{
            marginTop: 6,
            background: "rgba(200,16,46,0.06)",
            borderRadius: 14,
            padding: "12px 18px",
            textAlign: "right",
          }}
        >
          <div style={{ fontSize: 24, fontWeight: 700 }}>
            เฉลี่ยต่อเดือน <span style={{ color: RED }}>{baht(data.salePoint)}</span>
          </div>
          <div style={{ fontSize: 18, color: MUTED }}>
            รวม {baht(combined.total)}
            {combined.advancePayment > 0 ? " (รวมเงินล่วงหน้า)" : ""}
          </div>
        </div>
      </div>

      <Fineprint data={data} />
    </div>
  );
}

/* ───────────────────────── 5. Compare (same category side by side) ───────────────────────── */

type CompareLayout = { grid: CSSProperties; cellBase: CSSProperties; text: number };

function CompareRow({
  label,
  children,
  shade,
  note,
  layout: { grid, cellBase, text },
}: {
  label: string;
  children: ReactNode[];
  shade?: boolean;
  note?: string;
  layout: CompareLayout;
}) {
  return (
    <div style={{ ...grid, background: shade ? CREAM : "#FFFFFF", borderTop: `1.5px solid ${LINE}` }}>
      <div style={{ ...cellBase, textAlign: "left", fontSize: text - 1, color: MUTED, fontWeight: 600 }}>
        {label}
        {note && <div style={{ fontSize: text - 5, fontWeight: 400 }}>{note}</div>}
      </div>
      {children.map((child, i) => (
        <div key={i} style={{ ...cellBase, borderLeft: `1.5px solid ${LINE}`, fontSize: text }}>
          {child}
        </div>
      ))}
    </div>
  );
}

function CompareTemplate({ data, device }: { data: InfographicData; device: Device }) {
  const m = device === "mobile";
  const n = data.products.length;
  const pageW = m ? 760 : 1080;
  // Columns narrower than ~175px (4 models on the phone image) can't fit "งวด 13–60  ฿3,824" on one line.
  const tight = (pageW - (m ? 48 : 96) - (m ? 132 : 200)) / n < 175;
  const labelW = tight ? 112 : m ? 132 : 200;
  const dense = n >= 4 || (m && n >= 3);
  const specs = data.products.map((p) => productSpecs(p));
  const sheet = data.products.map((p) => sheetSpecs(p.model));
  const cheapest = Math.min(...data.products.map((p) => p.average));
  const big = tight ? 28 : dense ? 34 : 44;
  const text = dense ? 18 : 21;
  const grid: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${labelW}px repeat(${n}, minmax(0, 1fr))`,
    alignItems: "stretch",
  };
  const cellBase: CSSProperties = {
    padding: tight ? "12px 8px" : dense ? "12px 10px" : "14px 16px",
    textAlign: "center",
    overflowWrap: "anywhere",
  };
  const layout = { grid, cellBase, text };
  // Price rows: the cells of each fixed row (null = nothing to show for these products).
  const priceCells: Record<PriceRow, ReactNode[] | null> = {
    "price:start": data.products.map((p) => (
      <div
        key={p.model}
        style={{ fontSize: big, fontWeight: 800, color: RED, lineHeight: 1.1, whiteSpace: "nowrap" }}
      >
        {baht(p.schedule.rows[0]?.amount ?? p.firstBill)}
        <span style={{ fontSize: text - 3, fontWeight: 600 }}>/ด.</span>
      </div>
    )),
    "price:steps": data.products.map((p) =>
      // Mini table: bills on the left, amounts right-aligned in one column so long lists stay readable.
      // Narrow columns stack each bill range above its amount instead.
      tight ? (
        <div key={p.model} style={{ width: "100%", textAlign: "left", fontVariantNumeric: "tabular-nums" }}>
          {[
            ...(p.schedule.advancePayment > 0
              ? [{ key: "adv", label: "ล่วงหน้า", amount: p.schedule.advancePayment, color: "#92400E" }]
              : []),
            ...p.schedule.rows.map((row) => ({
              key: String(row.from),
              label: billRange(row.from, row.to),
              amount: row.amount,
              color: row.isPromotion ? RED : INK,
            })),
          ].map((r, i) => (
            <div key={r.key} style={{ padding: "4px 0", borderTop: i > 0 ? `1px dashed ${LINE}` : "none" }}>
              <div
                style={{
                  fontSize: text - 4,
                  color: r.key === "adv" ? r.color : MUTED,
                  lineHeight: 1.2,
                }}
              >
                {r.label}
              </div>
              <b style={{ fontSize: text - 1, color: r.color, whiteSpace: "nowrap" }}>{baht(r.amount)}</b>
            </div>
          ))}
        </div>
      ) : (
        <div
          key={p.model}
          style={{
            display: "grid",
            gridTemplateColumns: "auto auto",
            justifyContent: "space-between",
            columnGap: 10,
            width: "100%",
            fontSize: text - 2,
            fontVariantNumeric: "tabular-nums",
            textAlign: "left",
          }}
        >
          {p.schedule.advancePayment > 0 && (
            <>
              <span style={{ color: "#92400E", padding: "3px 0" }}>ล่วงหน้า</span>
              <b style={{ color: "#92400E", textAlign: "right", padding: "3px 0" }}>
                {baht(p.schedule.advancePayment)}
              </b>
            </>
          )}
          {p.schedule.rows.map((row, i) => {
            const line = i > 0 || p.schedule.advancePayment > 0 ? `1px dashed ${LINE}` : "none";
            return (
              <Fragment key={row.from}>
                <span style={{ color: MUTED, whiteSpace: "nowrap", padding: "3px 0", borderTop: line }}>
                  {billRange(row.from, row.to)}
                </span>
                <b
                  style={{
                    color: row.isPromotion ? RED : INK,
                    textAlign: "right",
                    whiteSpace: "nowrap",
                    padding: "3px 0",
                    borderTop: line,
                  }}
                >
                  {baht(row.amount)}
                </b>
              </Fragment>
            );
          })}
        </div>
      ),
    ),
    "price:total": data.products.map((p) => (
      <div key={p.model}>
        <div style={{ fontWeight: 700 }}>{baht(p.schedule.total)}</div>
        <div style={{ fontSize: text - 4, color: MUTED }}>{p.schedule.months} เดือน</div>
      </div>
    )),
    "price:saving": data.products.some((p) => p.schedule.savings > 0)
      ? data.products.map((p) => (
          <div key={p.model} style={{ fontWeight: 700, color: GREEN }}>
            {p.schedule.savings > 0 ? baht(p.schedule.savings) : "—"}
          </div>
        ))
      : null,
    "price:regular": data.products.map((p) => <div key={p.model}>{baht(p.regularPrice)}/ด.</div>),
    "price:promo": data.products.some((p) => p.promotion.length > 0)
      ? data.products.map((p) => (
          <div key={p.model} style={{ fontSize: text - 4, color: RED, lineHeight: 1.35 }}>
            {p.promotion.join(" · ") || "—"}
          </div>
        ))
      : null,
  };
  // Every row (prices and specs) in the staff's order; rows these products have nothing for are skipped.
  const rows = (data.specRows ?? defaultCompareRows())
    .map((id) => {
      if (isPriceRow(id)) {
        const cells = priceCells[id];
        return (
          cells && {
            id,
            extra: false,
            label: PRICE_ROWS[id],
            note: id === "price:saving" ? "เทียบราคาปกติ" : undefined,
            cells,
          }
        );
      }
      const extra = id.startsWith(SHEET_PREFIX) ? id.slice(SHEET_PREFIX.length) : null;
      const values = extra ? sheet.map((sp) => sp[extra]) : specs.map((sp) => sp[id as SpecLabel]);
      if (!values.some(Boolean)) return null;
      return {
        id,
        extra: !!extra,
        label: extra ?? specLabelFor(id as SpecLabel, data.products[0]?.category ?? ""),
        note: id === "ขนาดตัวเครื่อง (มม.)" ? "กว้าง × สูง × ลึก" : undefined,
        cells: values.map((value, j) => (
          <div key={j} style={{ fontSize: text - 2, lineHeight: 1.35 }}>
            {value ?? "—"}
          </div>
        )),
      };
    })
    .filter((row) => !!row);
  const hasExtra = rows.some((row) => row.extra);

  return (
    <div
      style={{
        width: pageW,
        background: "#FFFFFF",
        color: INK,
        padding: m ? "32px 24px 28px" : "48px 48px 40px",
        display: "flex",
        flexDirection: "column",
        gap: 22,
        fontFamily: "inherit",
      }}
    >
      {/* Logo top-left, title block right-aligned. */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <Logo height={m ? 36 : 44} />
        <div style={{ minWidth: 0, textAlign: "right" }}>
          <div style={{ fontSize: m ? 34 : 42, fontWeight: 800, lineHeight: 1.2 }}>
            เปรียบเทียบ{data.products[0]?.category ?? ""}
          </div>
          <div style={{ fontSize: m ? 19 : 22, color: MUTED }}>
            {/* One line: combo first (it explains the prices), then the promo period. */}
            {data.comboPercent > 0 && (
              <>
                <b style={{ color: GREEN, whiteSpace: "nowrap" }}>รวมคอมโบ −{data.comboPercent}%</b> ·{" "}
              </>
            )}
            <span style={{ whiteSpace: "nowrap" }}>โปร {data.period}</span>
          </div>
        </div>
      </div>

      <div style={{ border: `1.5px solid ${LINE}`, borderRadius: 20, overflow: "hidden" }}>
        {/* Product heads */}
        <div style={{ ...grid, background: "#FFFFFF" }}>
          <div />
          {data.products.map((p) => (
            <div
              key={p.model + p.contract}
              style={{ ...cellBase, borderLeft: `1.5px solid ${LINE}`, position: "relative" }}
            >
              {p.average === cheapest && n > 1 && (
                <span
                  style={{
                    position: "absolute",
                    top: 10,
                    right: 10,
                    background: RED,
                    color: "#FFF",
                    fontWeight: 800,
                    fontSize: text - 3,
                    borderRadius: 999,
                    padding: "3px 12px",
                    zIndex: 1,
                  }}
                >
                  ถูกสุด
                </span>
              )}
              <div style={{ display: "flex", justifyContent: "center" }}>
                <ProductPhoto product={p} size={dense ? 150 : 200} style={{ background: CREAM }} />
              </div>
              <div
                style={{
                  fontSize: text + 2,
                  fontWeight: 800,
                  marginTop: 10,
                  wordBreak: "break-all",
                  lineHeight: 1.25,
                }}
              >
                {shortModel(p.model)}
              </div>
              <div style={{ fontSize: text - 3, color: MUTED }}>{p.contract}</div>
            </div>
          ))}
        </div>

        {rows.map((row, i) => (
          <CompareRow layout={layout} key={row.id} label={row.label} note={row.note} shade={i % 2 === 0}>
            {row.cells}
          </CompareRow>
        ))}
      </div>

      {hasExtra && (
        <div style={{ fontSize: 15, color: MUTED, marginTop: -12 }}>สเปกเพิ่มเติมจากหน้าสินค้า lg.com/th</div>
      )}
      <Fineprint data={data} />
    </div>
  );
}

export function templateWidth(template: InfographicTemplate, device: Device): number {
  return device === "mobile" && template.mobileWidth ? template.mobileWidth : template.width;
}

export const infographicTemplates: InfographicTemplate[] = [
  {
    id: "poster",
    name: "โปสเตอร์ราคา",
    use: "โพสต์ Facebook / IG / LINE VOOM",
    size: "1080×1350 (4:5) · มือถือ",
    width: 1080,
    height: 1350,
    Component: PosterTemplate,
  },
  {
    id: "quote",
    name: "ใบเสนอราคา",
    use: "ส่งลูกค้าทางแชท / พิมพ์ A4",
    size: "มือถือ หรือ A4 (คอม/พิมพ์)",
    width: 1080,
    mobileWidth: 720,
    height: null,
    Component: QuoteTemplate,
  },
  {
    id: "story",
    name: "สตอรี่ไทม์ไลน์",
    use: "IG / Facebook Story, TikTok",
    size: "1080×1920 (9:16) · มือถือ",
    width: 1080,
    height: 1920,
    Component: StoryTemplate,
  },
  {
    id: "web",
    name: "แบบหน้าเว็บ",
    use: "หน้าตาเหมือนหน้าราคา มีกล่องรายเดือน",
    size: "มือถือ หรือ คอม · สูงตามรายการ",
    width: 1080,
    mobileWidth: 720,
    height: null,
    Component: WebTemplate,
  },
  {
    id: "compare",
    name: "เปรียบเทียบรุ่น",
    use: "สินค้าประเภทเดียวกัน 2–4 รุ่น เทียบราคา + spec",
    size: "มือถือ หรือ คอม · ภาพละ 4 รุ่น",
    width: 1080,
    mobileWidth: 760,
    height: null,
    Component: CompareTemplate,
  },
];
