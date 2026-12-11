import type { ComboPromotion } from "@/lib/price-list";

/**
 * Current LG Subscribe promotion (popup + landing page). The module keeps its Subscribe Day name,
 * campaign "Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง" ลดเพิ่ม 15%:
 * 11 – 20 December 2569 (2026), Asia/Bangkok, ending at midnight on 21 December 2569.
 */
export const SUBSCRIBE_DAY_START = "2026-12-11T00:00:00+07:00";
export const SUBSCRIBE_DAY_END = "2026-12-21T00:00:00+07:00";
/** Last campaign day (inclusive, Bangkok) for the staff price-list combo rules. */
const SUBSCRIBE_DAY_LAST_DAY = "2026-12-20";

export const subscribeDayCampaign = {
  image: "/images/campaigns/lg-happy-subscribe-day-15-2026-12.webp",
  imageWidth: 1254,
  imageHeight: 1254,
  path: "/subscribe-year-end/",
  /** Paths used by previous promotions and older ads; they forward to `path` while active. */
  legacyPaths: ["/subscribe-day/", "/subscribe-anniversary/"],
  maxDiscountPercent: 15,
  /** Short name staff see on the price list (/price-list/) for this campaign's combo. */
  comboLabel: "Happy Subscribe Day",
  dateLabel: "11 ธ.ค.69 – 20 ธ.ค.69",
  endLabel: "20 ธ.ค. 69",
  ctaLabel: "กดปุ่มนี้เพื่อแอดไลน์รับโปรโมชั่น",
  dialogLabel: "โปรโมชัน LG Subscribe Happy Subscribe Day",
  closeLabel: "ปิดโปรโมชัน LG Subscribe Happy Subscribe Day",
  description:
    "Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง ลูกค้าเก่าและลูกค้าใหม่ลดเพิ่ม 15% โปรโมชัน 11 – 20 ธันวาคม 2569 ตามเวลาไทย สอบถามรายละเอียดและเงื่อนไขผ่าน LINE",
  alt: "LG Subscribe Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง ลูกค้าเก่า เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 11 ธ.ค. 69 – 20 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
} as const;

/**
 * The banner's offer as combo rules for the staff price list (/price-list/):
 * new customer 2+ Subscription units or existing customer 1+ added unit → 15% off each bill,
 * applied like the PDF combo (after the single-product promotion). Inclusive Bangkok dates.
 * @why It outranks the PDF combo (Price list Dec_V1 p.58, 10%) while both run; LG does not stack them,
 * so from 21 Dec the PDF combo applies again on its own.
 */
export const subscribeDayCombos: ComboPromotion[] = [
  {
    name: "Happy Subscribe Day (แบนเนอร์)",
    page: 0,
    customer: "new",
    minUnits: 2,
    percent: subscribeDayCampaign.maxDiscountPercent,
    from: SUBSCRIBE_DAY_START.slice(0, 10),
    to: SUBSCRIBE_DAY_LAST_DAY,
    source: "campaign",
  },
  {
    name: "Happy Subscribe Day (แบนเนอร์)",
    page: 0,
    customer: "existing",
    minUnits: 1,
    percent: subscribeDayCampaign.maxDiscountPercent,
    from: SUBSCRIBE_DAY_START.slice(0, 10),
    to: SUBSCRIBE_DAY_LAST_DAY,
    source: "campaign",
  },
];

export const subscribeDayPopupStorageKey = `lg-subscribe-day-popup:${SUBSCRIBE_DAY_END}`;

export function isSubscribeDayPath(pathname: string | null | undefined): boolean {
  return (
    pathname === subscribeDayCampaign.path ||
    (subscribeDayCampaign.legacyPaths as readonly string[]).includes(pathname ?? "")
  );
}

export function isSubscribeDayActive(now: Date = new Date()): boolean {
  return now >= new Date(SUBSCRIBE_DAY_START) && now < new Date(SUBSCRIBE_DAY_END);
}

export function wasSubscribeDayPopupDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(subscribeDayPopupStorageKey) === "1";
  } catch {
    return false;
  }
}

/**
 * @why The mounted popup also remembers dismissal when storage is unavailable.
 */
export function markSubscribeDayPopupDismissed(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(subscribeDayPopupStorageKey, "1");
  } catch {
  }
}
