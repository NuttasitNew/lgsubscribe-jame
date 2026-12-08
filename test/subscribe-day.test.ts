import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isSubscribeDayActive,
  markSubscribeDayPopupDismissed,
  subscribeDayCampaign,
  subscribeDayPopupStorageKey,
  SUBSCRIBE_DAY_END,
  SUBSCRIBE_DAY_START,
  wasSubscribeDayPopupDismissed,
} from "@/lib/subscribe-day";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("LG Subscribe December Special Combo window (8 – 31 Dec)", () => {
  it.each([
    ["2026-12-07T23:59:59.999+07:00", false],
    ["2026-12-08T00:00:00+07:00", true],
    ["2026-12-15T14:05:00+07:00", true],
    ["2026-12-31T23:59:59.999+07:00", true],
    ["2027-01-01T00:00:00+07:00", false],
  ])("has the expected visibility at %s", (timestamp, active) => {
    expect(isSubscribeDayActive(new Date(timestamp))).toBe(active);
  });

  it("uses Thailand offsets independent of the visitor's local timezone", () => {
    expect(SUBSCRIBE_DAY_START).toBe("2026-12-08T00:00:00+07:00");
    expect(SUBSCRIBE_DAY_END).toBe("2027-01-01T00:00:00+07:00");
    expect(isSubscribeDayActive(new Date("2026-12-07T17:00:00.000Z"))).toBe(
      true,
    );
    expect(isSubscribeDayActive(new Date("2026-12-31T17:00:00.000Z"))).toBe(
      false,
    );
  });

  it("uses the year-end poster on a campaign-specific public path", () => {
    expect(subscribeDayCampaign.image).toBe(
      "/images/campaigns/lg-subscribe-december-combo-10-2026-12.webp",
    );
    expect(subscribeDayCampaign.path).toBe("/subscribe-year-end/");
    expect(subscribeDayCampaign.legacyPaths).toEqual(["/subscribe-day/", "/subscribe-anniversary/"]);
    expect(
      existsSync(join(process.cwd(), "public", subscribeDayCampaign.image)),
    ).toBe(true);
    expect(subscribeDayCampaign.maxDiscountPercent).toBe(10);
    expect(subscribeDayCampaign.dateLabel).toBe("8 ธ.ค.69 – 31 ธ.ค.69");
    expect(subscribeDayCampaign.alt).toContain("โปรโมชัน 8 ธ.ค. 69 – 31 ธ.ค. 69");
    expect(subscribeDayCampaign.alt).toContain("ลดเพิ่ม 10%");
    expect(subscribeDayCampaign.alt).toContain("December Special Combo Promotion");
  });

  it("remembers a closed popup only for the current website session", () => {
    expect(wasSubscribeDayPopupDismissed()).toBe(false);
    markSubscribeDayPopupDismissed();
    expect(window.sessionStorage.getItem(subscribeDayPopupStorageKey)).toBe(
      "1",
    );
    expect(window.localStorage.getItem(subscribeDayPopupStorageKey)).toBeNull();
    expect(wasSubscribeDayPopupDismissed()).toBe(true);
  });

  it("ignores the September campaign's dismissal and previous-session local storage", () => {
    window.sessionStorage.setItem(
      "lg-subscribe-day-popup:2026-09-21T00:00:00+07:00",
      "1",
    );
    window.localStorage.setItem(subscribeDayPopupStorageKey, "1");
    expect(wasSubscribeDayPopupDismissed()).toBe(false);

    markSubscribeDayPopupDismissed();
    window.sessionStorage.clear();
    expect(wasSubscribeDayPopupDismissed()).toBe(false);
  });

  it("handles disabled browser storage without throwing", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });
    expect(wasSubscribeDayPopupDismissed()).toBe(false);
    expect(() => markSubscribeDayPopupDismissed()).not.toThrow();
  });
});
