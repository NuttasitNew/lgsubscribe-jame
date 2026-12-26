import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SubscribeDayPage, { generateMetadata } from "@/feature/public/subscribe-day/components/subscribe-day-page";
import { getSubscribeDayProducts } from "@/feature/public/subscribe-day/subscribe-day-products";

import { getSubscriptionFirstBillPrice } from "@/lib/subscription-starting-prices";

const redirect = vi.hoisted(() =>
  vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
);

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));

const page = (kw?: string) => SubscribeDayPage({ searchParams: Promise.resolve({ kw }) });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  redirect.mockClear();
});

describe("LG Subscribe Happy Subscribe Day page", () => {
  it("shows the offers during the campaign", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-20T23:59:59+07:00") });
    render(await page());
    const heading = screen.getByRole("heading", { level: 1 }).textContent;
    expect(heading).toContain("LG Subscribe");
    expect(heading).toContain("ลดเพิ่ม 15%");
    expect(heading).not.toContain("มัลดีฟส์");
    expect(screen.getByText("Happy Subscribe Day")).toBeTruthy();
    expect(screen.getByText(/11 ธ.ค.69 – 20 ธ.ค.69/)).toBeTruthy();
    const cards = screen.getAllByRole("article").map((card) => card.textContent);
    expect(cards[0]).toContain("ลูกค้าเก่า");
    expect(cards[0]).toContain("Subscribe ตั้งแต่ 1 เครื่องขึ้นไป");
    expect(cards[1]).toContain("ลูกค้าใหม่");
    expect(cards[1]).toContain("Subscribe ตั้งแต่ 2 เครื่องขึ้นไป");
    expect(cards.every((card) => card?.includes("ลดเพิ่ม15%"))).toBe(true);
    expect(screen.getByText("โปรถึง 20 ธ.ค. 69 สนใจแอดไลน์ได้เลย")).toBeTruthy();
  });

  it("switches to the December Combo poster and 10% from 21 Dec", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-21T00:00:00+07:00") });
    render(await page("ตู้เย็น lg รายเดือน"));
    const heading = screen.getByRole("heading", { level: 1 }).textContent;
    expect(heading).toContain("คอมโบส่งท้ายปี");
    expect(heading).toContain("ลดเพิ่ม 10%");
    expect(screen.getByText("December Special Combo Promotion")).toBeTruthy();
    expect(screen.getAllByText("จาก ฿149 ลดเพิ่ม 10%")).toHaveLength(4);
    expect(screen.getByText("โปรถึง 31 ธ.ค. 69 สนใจแอดไลน์ได้เลย")).toBeTruthy();
    expect(String((await generateMetadata()).title)).toContain("December Special Combo");
  });

  it("switches to Year-End Celebration and 15% from 26 Dec", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-26T00:00:00+07:00") });
    render(await page("ตู้เย็น lg รายเดือน"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("ลดเพิ่ม 15%");
    expect(screen.getByText("Year-End Celebration")).toBeTruthy();
    expect(screen.getByText(/26 ธ.ค.69 – 31 ธ.ค.69/)).toBeTruthy();
    expect(screen.getAllByText("จาก ฿149 ลดเพิ่ม 15%")).toHaveLength(4);
    expect(String((await generateMetadata()).title)).toContain("26 – 31 ธ.ค. 69");
  });

  it.each(["2026-12-10T23:59:59+07:00", "2027-01-01T00:00:00+07:00"])(
    "redirects home at %s",
    async (now) => {
      vi.useFakeTimers({ now: new Date(now) });
      await expect(page()).rejects.toThrow("redirect:/");
    },
  );

  it("shows products of the category in the ad keyword", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00+07:00") });
    render(await page("ตู้เย็น lg รายเดือน"));
    expect(screen.getByRole("heading", { name: "ตู้เย็นแนะนำ" })).toBeTruthy();
    expect(screen.getAllByText("฿126.65")).toHaveLength(4);
    expect(screen.getAllByText("จาก ฿149 ลดเพิ่ม 15%")).toHaveLength(4);
    expect(screen.getByText("ราคาปกติ ฿399/เดือน")).toBeTruthy();
    expect(screen.getByRole("link", { name: "ดูตู้เย็นทุกรุ่น" }).getAttribute("href")).toContain(
      `?category=${encodeURIComponent("ตู้เย็น")}`,
    );
    expect(screen.getByRole("img", { name: /ก่อนติดตั้งในบ้านลูกค้า/ })).toBeTruthy();
  });

  it.each([
    ["เครื่อง ซัก ผ้า lg", "เครื่องซักผ้าและอบผ้า"],
    ["lg wash tower", "เครื่องซักผ้าและอบผ้า"],
    ["ตู้เย็นรายเดือน", "ตู้เย็น"],
    ["ผ่อนแอร์ lg", "เครื่องปรับอากาศ"],
    ["เครื่องกรองน้ำ lg", "เครื่องกรองน้ำ"],
    ["เครื่องฟอกอากาศ lg", "เครื่องฟอกอากาศ"],
    ["lg oled", "ทีวีและเครื่องเสียง"],
  ])("maps %s to %s", (keyword, category) => {
    const { products } = getSubscribeDayProducts(keyword);
    expect(products.length).toBeGreaterThan(0);
    expect(products.every((product) => product.category === category)).toBe(true);
  });

  it.each([undefined, "lg subscribe", "lg subscribe คือ"])("falls back to one product per top category for %s", (keyword) => {
    const { label, products } = getSubscribeDayProducts(keyword);
    expect(label).toBeNull();
    expect(products.map((product) => product.category)).toEqual([
      "เครื่องซักผ้าและอบผ้า",
      "ตู้เย็น",
      "เครื่องกรองน้ำ",
      "เครื่องปรับอากาศ",
    ]);
  });

  it("reads first-bill prices from the price list", () => {
    expect(getSubscriptionFirstBillPrice("WD110MN")).toBe(99);
    expect(getSubscriptionFirstBillPrice("WT1410NHEG")).toBe(149);
    expect(getSubscriptionFirstBillPrice("NOT-A-MODEL")).toBeNull();
  });

  it("shows the poster's LG has Everything line and the agent disclaimer", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00+07:00") });
    render(await page());
    const banner = screen.getByRole("heading", { name: "LG has Everything", level: 2 }).parentElement!;
    expect(banner.textContent).toContain("ครบเครื่องคุณภาพ");
    expect(screen.queryByText(/มัลดีฟส์/)).toBeNull();
    expect(screen.getByText(/ไม่ใช่ LG Electronics/)).toBeTruthy();
  });

  it("uses the campaign dates in the page metadata", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00+07:00") });
    const metadata = await generateMetadata();
    expect(String(metadata.title)).toContain("11 – 20 ธ.ค. 69");
    expect(metadata.description).toContain("Happy Subscribe Day");
  });

  it("stays out of search results", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00+07:00") });
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: true });
  });
});

describe.each(["subscribe-day", "subscribe-anniversary"])("legacy /%s/ path", (legacy) => {
  it("forwards to the current campaign page with the ad keyword", async () => {
    const { default: LegacyPage } = await import(`@/app/(public)/${legacy}/page.tsx`);
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00+07:00") });
    await expect(LegacyPage({ searchParams: Promise.resolve({ kw: "ตู้เย็น lg" }) })).rejects.toThrow(
      `redirect:/subscribe-year-end/?kw=${encodeURIComponent("ตู้เย็น lg").replace(/%20/g, "+")}`,
    );
  });

  it("sends visitors home outside the campaign", async () => {
    const { default: LegacyPage } = await import(`@/app/(public)/${legacy}/page.tsx`);
    vi.useFakeTimers({ now: new Date("2027-01-01T00:00:00+07:00") });
    await expect(LegacyPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect:/");
  });
});
