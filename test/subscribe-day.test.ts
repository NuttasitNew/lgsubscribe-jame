import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSubscribeDayCampaign,
  isSubscribeDayActive,
  markSubscribeDayPopupDismissed,
  subscribeDayCampaigns,
  subscribeDayCombos,
  subscribeDayPage,
  subscribeDayPopupStorageKey,
  SUBSCRIBE_DAY_END,
  SUBSCRIBE_DAY_START,
  wasSubscribeDayPopupDismissed,
} from "@/lib/subscribe-day";

const [happy, december, yearEnd] = subscribeDayCampaigns;
const happyKey = subscribeDayPopupStorageKey(happy);

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("LG Subscribe banner campaigns: Happy Subscribe Day 11 – 20 Dec, December Combo to 25 Dec, Year-End Celebration to 31 Dec, Happy Subscribe Day in Jan 2027", () => {
  it.each([
    ["2026-12-10T23:59:59.999+07:00", null],
    ["2026-12-11T00:00:00+07:00", "Happy Subscribe Day"],
    ["2026-12-15T14:05:00+07:00", "Happy Subscribe Day"],
    ["2026-12-20T23:59:59.999+07:00", "Happy Subscribe Day"],
    ["2026-12-21T00:00:00+07:00", "December Combo"],
    ["2026-12-25T23:59:59.999+07:00", "December Combo"],
    ["2026-12-26T00:00:00+07:00", "Year-End Celebration"],
    ["2026-12-31T23:59:59.999+07:00", "Year-End Celebration"],
    ["2027-01-01T00:00:00+07:00", "Happy Subscribe Day"],
    ["2027-01-31T23:59:59.999+07:00", "Happy Subscribe Day"],
    ["2027-02-01T00:00:00+07:00", null],
  ])("runs the expected campaign at %s", (timestamp, label) => {
    expect(getSubscribeDayCampaign(new Date(timestamp))?.comboLabel ?? null).toBe(label);
    expect(isSubscribeDayActive(new Date(timestamp))).toBe(label !== null);
  });

  it("uses Thailand offsets independent of the visitor's local timezone", () => {
    expect(SUBSCRIBE_DAY_START).toBe("2026-12-11T00:00:00+07:00");
    expect(SUBSCRIBE_DAY_END).toBe("2027-02-01T00:00:00+07:00");
    expect(getSubscribeDayCampaign(new Date("2026-12-10T17:00:00.000Z"))).toBe(happy);
    expect(getSubscribeDayCampaign(new Date("2026-12-20T17:00:00.000Z"))).toBe(december);
    expect(isSubscribeDayActive(new Date("2027-01-31T17:00:00.000Z"))).toBe(false);
  });

  it("keeps campaign windows back to back without overlap", () => {
    for (let i = 1; i < subscribeDayCampaigns.length; i++) {
      expect(new Date(subscribeDayCampaigns[i].start).getTime()).toBeGreaterThanOrEqual(
        new Date(subscribeDayCampaigns[i - 1].end).getTime(),
      );
    }
  });

  it("shows each campaign's own poster on the shared public path", () => {
    expect(subscribeDayPage.path).toBe("/subscribe-year-end/");
    expect(subscribeDayPage.legacyPaths).toEqual(["/subscribe-day/", "/subscribe-anniversary/"]);
    expect(happy.image).toBe("/images/campaigns/lg-happy-subscribe-day-15-2026-12.webp");
    expect(december.image).toBe("/images/campaigns/lg-subscribe-december-combo-10-2026-12.webp");
    for (const campaign of subscribeDayCampaigns) {
      expect(existsSync(join(process.cwd(), "public", campaign.image))).toBe(true);
    }
    expect(happy.maxDiscountPercent).toBe(15);
    expect(happy.dateLabel).toBe("11 ธ.ค.69 – 20 ธ.ค.69");
    expect(happy.alt).toContain("โปรโมชัน 11 ธ.ค. 69 – 20 ธ.ค. 69");
    expect(happy.alt).toContain("ลดเพิ่ม 15%");
    expect(december.maxDiscountPercent).toBe(10);
    expect(december.alt).toContain("ลดเพิ่ม 10%");
    expect(december.endLabel).toBe("31 ธ.ค. 69");
    expect(yearEnd.image).toBe("/images/campaigns/lg-subscribe-year-end-celebration-15-2026-12.webp");
    expect(yearEnd.maxDiscountPercent).toBe(15);
    expect(yearEnd.dateLabel).toBe("26 ธ.ค.69 – 31 ธ.ค.69");
    expect(yearEnd.alt).toContain("ลดเพิ่ม 15%");
  });

  it("turns each campaign into staff combo rules on its own Bangkok dates", () => {
    expect(subscribeDayCombos.map((c) => [c.label, c.customer, c.minUnits, c.percent, c.from, c.to])).toEqual([
      ["Happy Subscribe Day", "new", 2, 15, "2026-12-11", "2026-12-20"],
      ["Happy Subscribe Day", "existing", 1, 15, "2026-12-11", "2026-12-20"],
      ["December Combo", "new", 2, 10, "2026-12-21", "2026-12-25"],
      ["December Combo", "existing", 1, 10, "2026-12-21", "2026-12-25"],
      ["Year-End Celebration", "new", 2, 15, "2026-12-26", "2026-12-31"],
      ["Year-End Celebration", "existing", 1, 15, "2026-12-26", "2026-12-31"],
      ["Happy Subscribe Day", "new", 2, 15, "2027-01-01", "2027-01-31"],
      ["Happy Subscribe Day", "existing", 1, 15, "2027-01-01", "2027-01-31"],
    ]);
  });

  it("remembers a closed popup only for the current website session and only for that campaign", () => {
    expect(wasSubscribeDayPopupDismissed(happy)).toBe(false);
    markSubscribeDayPopupDismissed(happy);
    expect(window.sessionStorage.getItem(happyKey)).toBe("1");
    expect(window.localStorage.getItem(happyKey)).toBeNull();
    expect(wasSubscribeDayPopupDismissed(happy)).toBe(true);
    expect(wasSubscribeDayPopupDismissed(december)).toBe(false);
  });

  it("ignores the September campaign's dismissal and previous-session local storage", () => {
    window.sessionStorage.setItem("lg-subscribe-day-popup:2026-09-21T00:00:00+07:00", "1");
    window.localStorage.setItem(happyKey, "1");
    expect(wasSubscribeDayPopupDismissed(happy)).toBe(false);

    markSubscribeDayPopupDismissed(happy);
    window.sessionStorage.clear();
    expect(wasSubscribeDayPopupDismissed(happy)).toBe(false);
  });

  it("handles disabled browser storage without throwing", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });
    expect(wasSubscribeDayPopupDismissed(happy)).toBe(false);
    expect(() => markSubscribeDayPopupDismissed(happy)).not.toThrow();
  });
});
