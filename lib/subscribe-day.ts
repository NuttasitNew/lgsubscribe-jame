import type { ComboPromotion } from "@/lib/price-list";

/**
 * One LG Subscribe banner campaign (popup + landing page + staff combo). Times are ISO with the Bangkok offset;
 * `end` is exclusive (midnight after the last day).
 */
export type SubscribeDayCampaign = {
  start: string;
  end: string;
  image: string;
  imageWidth: number;
  imageHeight: number;
  maxDiscountPercent: number;
  /** Short name staff see on the price list (/price-list/) for this campaign's combo. */
  comboLabel: string;
  /** Pill above the landing page heading. */
  badge: string;
  /** Second line of the landing page heading, before "ลดเพิ่ม N%". */
  headline: string;
  pageTitle: string;
  pageDescription: string;
  dateLabel: string;
  endLabel: string;
  dialogLabel: string;
  closeLabel: string;
  description: string;
  alt: string;
};

/** What every campaign shares: the landing page and its LINE button. */
export const subscribeDayPage = {
  path: "/subscribe-year-end/",
  /** Paths used by previous promotions and older ads; they forward to `path` while a campaign runs. */
  legacyPaths: ["/subscribe-day/", "/subscribe-anniversary/"],
  ctaLabel: "กดปุ่มนี้เพื่อแอดไลน์รับโปรโมชั่น",
} as const;

/**
 * Banner campaigns in date order; the popup, landing page and staff combo follow whichever runs now.
 * @invariant Windows must not overlap: `getSubscribeDayCampaign` returns the first match.
 * @why Happy Subscribe Day (15%) interrupts December Special Combo (10%, Price list Dec_V1 p.58), which resumes on 21 Dec
 * until Year-End Celebration (15%) replaces it on 26 Dec; Happy Subscribe Day (15%) runs all of January 2027.
 */
export const subscribeDayCampaigns: readonly SubscribeDayCampaign[] = [
  {
    start: "2026-12-11T00:00:00+07:00",
    end: "2026-12-21T00:00:00+07:00",
    image: "/images/campaigns/lg-happy-subscribe-day-15-2026-12.webp",
    imageWidth: 1254,
    imageHeight: 1254,
    maxDiscountPercent: 15,
    comboLabel: "Happy Subscribe Day",
    badge: "Happy Subscribe Day",
    headline: "ส่งท้ายปีดีลสุดปัง",
    pageTitle: "LG Subscribe Happy Subscribe Day ลดเพิ่ม 15% | 11 – 20 ธ.ค. 69",
    pageDescription:
      "LG Subscribe Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง ลูกค้าเก่า Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 11 ธ.ค. 69 – 20 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
    dateLabel: "11 ธ.ค.69 – 20 ธ.ค.69",
    endLabel: "20 ธ.ค. 69",
    dialogLabel: "โปรโมชัน LG Subscribe Happy Subscribe Day",
    closeLabel: "ปิดโปรโมชัน LG Subscribe Happy Subscribe Day",
    description:
      "Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง ลูกค้าเก่าและลูกค้าใหม่ลดเพิ่ม 15% โปรโมชัน 11 – 20 ธันวาคม 2569 ตามเวลาไทย สอบถามรายละเอียดและเงื่อนไขผ่าน LINE",
    alt: "LG Subscribe Happy Subscribe Day ส่งท้ายปีด้วยดีลสุดปัง ลูกค้าเก่า เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 11 ธ.ค. 69 – 20 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
  },
  {
    start: "2026-12-21T00:00:00+07:00",
    end: "2026-12-26T00:00:00+07:00",
    image: "/images/campaigns/lg-subscribe-december-combo-10-2026-12.webp",
    imageWidth: 1254,
    imageHeight: 1254,
    maxDiscountPercent: 10,
    comboLabel: "December Combo",
    badge: "December Special Combo Promotion",
    headline: "คอมโบส่งท้ายปี",
    pageTitle: "LG Subscribe December Special Combo Promotion ลดเพิ่ม 10% | ถึง 31 ธ.ค. 69",
    pageDescription:
      "LG Subscribe December Special Combo Promotion ลูกค้าเก่า Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 10% ลูกค้าใหม่ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 10% โปรโมชัน 8 ธ.ค. 69 – 31 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
    dateLabel: "8 ธ.ค.69 – 31 ธ.ค.69",
    endLabel: "31 ธ.ค. 69",
    dialogLabel: "โปรโมชัน LG Subscribe December Special Combo Promotion",
    closeLabel: "ปิดโปรโมชัน LG Subscribe December Special Combo Promotion",
    description:
      "December Special Combo Promotion ลูกค้าเก่าและลูกค้าใหม่ลดเพิ่ม 10% โปรโมชันถึง 31 ธันวาคม 2569 ตามเวลาไทย สอบถามรายละเอียดและเงื่อนไขผ่าน LINE",
    alt: "LG Subscribe December Special Combo Promotion ลูกค้าเก่า เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 10% ลูกค้าใหม่ เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 10% โปรโมชัน 8 ธ.ค. 69 – 31 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
  },
  {
    start: "2026-12-26T00:00:00+07:00",
    end: "2027-01-01T00:00:00+07:00",
    image: "/images/campaigns/lg-subscribe-year-end-celebration-15-2026-12.webp",
    imageWidth: 1254,
    imageHeight: 1254,
    maxDiscountPercent: 15,
    comboLabel: "Year-End Celebration",
    badge: "Year-End Celebration",
    headline: "ฉลองส่งท้ายปี",
    pageTitle: "LG Subscribe Year-End Celebration ลดเพิ่ม 15% | 26 – 31 ธ.ค. 69",
    pageDescription:
      "LG Subscribe Year-End Celebration ลูกค้าเก่า Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 26 ธ.ค. 69 – 31 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
    dateLabel: "26 ธ.ค.69 – 31 ธ.ค.69",
    endLabel: "31 ธ.ค. 69",
    dialogLabel: "โปรโมชัน LG Subscribe Year-End Celebration",
    closeLabel: "ปิดโปรโมชัน LG Subscribe Year-End Celebration",
    description:
      "Year-End Celebration ลูกค้าเก่าและลูกค้าใหม่ลดเพิ่ม 15% โปรโมชัน 26 – 31 ธันวาคม 2569 ตามเวลาไทย สอบถามรายละเอียดและเงื่อนไขผ่าน LINE",
    alt: "LG Subscribe Year-End Celebration ลูกค้าเก่า เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 26 ธ.ค. 69 – 31 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
  },
  {
    start: "2027-01-01T00:00:00+07:00",
    end: "2027-02-01T00:00:00+07:00",
    image: "/images/campaigns/lg-happy-subscribe-day-15-2027-01.webp",
    imageWidth: 1254,
    imageHeight: 1254,
    maxDiscountPercent: 15,
    comboLabel: "Happy Subscribe Day",
    badge: "Happy Subscribe Day",
    headline: "ต้อนรับปีใหม่",
    pageTitle: "LG Subscribe Happy Subscribe Day ลดเพิ่ม 15% | 1 – 31 ม.ค. 70",
    pageDescription:
      "LG Subscribe Happy Subscribe Day ต้อนรับปีใหม่ ลูกค้าเก่า Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 1 ม.ค. 70 – 31 ม.ค. 70 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
    dateLabel: "1 ม.ค.70 – 31 ม.ค.70",
    endLabel: "31 ม.ค. 70",
    dialogLabel: "โปรโมชัน LG Subscribe Happy Subscribe Day",
    closeLabel: "ปิดโปรโมชัน LG Subscribe Happy Subscribe Day",
    description:
      "Happy Subscribe Day ต้อนรับปีใหม่ ลูกค้าเก่าและลูกค้าใหม่ลดเพิ่ม 15% โปรโมชัน 1 – 31 มกราคม 2570 ตามเวลาไทย สอบถามรายละเอียดและเงื่อนไขผ่าน LINE",
    alt: "LG Subscribe Happy Subscribe Day ลูกค้าเดิม เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 15% ลูกค้าใหม่ เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 15% โปรโมชัน 1 ม.ค. 70 – 31 ม.ค. 70 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
  },
];

/** Start of the first campaign and (exclusive) end of the last. */
export const SUBSCRIBE_DAY_START = subscribeDayCampaigns[0].start;
export const SUBSCRIBE_DAY_END = subscribeDayCampaigns[subscribeDayCampaigns.length - 1].end;

/** The campaign running at `now`, or null between/after campaigns. */
export function getSubscribeDayCampaign(now: Date = new Date()): SubscribeDayCampaign | null {
  return subscribeDayCampaigns.find((c) => now >= new Date(c.start) && now < new Date(c.end)) ?? null;
}

export function isSubscribeDayActive(now: Date = new Date()): boolean {
  return getSubscribeDayCampaign(now) !== null;
}

/** Every start/end time, sorted, so a page left open can switch posters exactly on time. */
export const subscribeDayBoundaries = [
  ...new Set(subscribeDayCampaigns.flatMap((c) => [c.start, c.end])),
].map((t) => new Date(t).getTime()).sort((a, b) => a - b);

const lastDay = (end: string) =>
  new Date(new Date(end).getTime() - 1).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

/**
 * Each banner as combo rules for the staff price list (/price-list/):
 * new customer 2+ Subscription units or existing customer 1+ added unit → the banner's percent off each bill,
 * applied like the PDF combo (after the single-product promotion). Inclusive Bangkok dates.
 * @why LG does not stack combos: `findCombo` takes the larger percent, and the banner on a tie, so its name shows.
 */
export const subscribeDayCombos: ComboPromotion[] = subscribeDayCampaigns.flatMap((c) =>
  (
    [
      ["new", 2],
      ["existing", 1],
    ] as const
  ).map(([customer, minUnits]) => ({
    name: `${c.comboLabel} (แบนเนอร์)`,
    label: c.comboLabel,
    page: 0,
    customer,
    minUnits,
    percent: c.maxDiscountPercent,
    from: c.start.slice(0, 10),
    to: lastDay(c.end),
    source: "campaign" as const,
  })),
);

/**
 * @why Keyed by the campaign's start, which stays unique when a running campaign is cut short by a new one
 * that ends on the same day; dismissing one poster must not hide the next.
 */
export function subscribeDayPopupStorageKey(campaign: SubscribeDayCampaign): string {
  return `lg-subscribe-day-popup:${campaign.start}`;
}

export function isSubscribeDayPath(pathname: string | null | undefined): boolean {
  return (
    pathname === subscribeDayPage.path ||
    (subscribeDayPage.legacyPaths as readonly string[]).includes(pathname ?? "")
  );
}

export function wasSubscribeDayPopupDismissed(campaign: SubscribeDayCampaign): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(subscribeDayPopupStorageKey(campaign)) === "1";
  } catch {
    return false;
  }
}

/**
 * @why The mounted popup also remembers dismissal when storage is unavailable.
 */
export function markSubscribeDayPopupDismissed(campaign: SubscribeDayCampaign): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(subscribeDayPopupStorageKey(campaign), "1");
  } catch {
  }
}
