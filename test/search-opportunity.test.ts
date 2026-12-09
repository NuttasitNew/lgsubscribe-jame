import { describe, expect, it } from "vitest";
import {
  addDays,
  buildWeeklySearchTotals,
  evaluateWatchChanges,
  findSearchOpportunities,
} from "@/feature/backoffice/seo/search-opportunity/helper/build-search-opportunity.helper";
import { activeWatchChanges } from "@/lib/seo/page-watch-check.helper";
import { findPageSeoProblems, parsePageSeoSignals } from "@/lib/seo/page-seo-signals";
import { classifySearchTerm } from "@/lib/seo/search-terms";
import type { SeoPageChange } from "@/lib/seo/page-changes";

const site = "https://www.lgthailand-subscribe.com";
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const days = (start: string, count: number) => Array.from({ length: count }, (_, index) => addDays(start, index));

describe("classifySearchTerm", () => {
  it("separates our own site, the LG Subscribe programme (with misspellings) and generic searches", () => {
    expect(classifySearchTerm("lgthailand-subscribe")).toBe("brand");
    expect(classifySearchTerm("ตัวแทนขาย lg subscribe")).toBe("brand");
    expect(classifySearchTerm("LGF216232")).toBe("brand");
    expect(classifySearchTerm('"lg subscribe"')).toBe("program");
    expect(classifySearchTerm("lg subcribe ดีไหม")).toBe("program");
    expect(classifySearchTerm("แอลจี ซับสไครบ์")).toBe("program");
    expect(classifySearchTerm("เช่าเครื่องซักผ้า lg")).toBe("generic");
    expect(classifySearchTerm("fx1414s2ka ราคา")).toBe("generic");
  });
});

describe("findSearchOpportunities", () => {
  const recentDays = days("2026-12-01", 14);
  const previousDays = days("2026-11-17", 14);
  const row = (date: string, page: string, query: string, impressions: number, position: number) => ({
    date: day(date),
    page: `${site}${page}`,
    query,
    clicks: 0,
    impressions,
    position,
  });

  it("waits for data instead of claiming growth when the recent 14 days are incomplete", () => {
    const report = findSearchOpportunities(["2026-12-07", "2026-12-08"], [row("2026-12-08", "/faq/", "lg subscribe ยกเลิก", 5, 9)]);
    expect(report.state).toBe("waiting_for_data");
    expect(report.recent?.daysCovered).toBe(2);
    expect(report.opportunities).toHaveLength(1);
    expect(report.opportunities[0].previousImpressions).toBeNull();
  });

  it("keeps position 4–15 pages whose non-brand impressions grew, ignoring brand queries", () => {
    const rows = [
      row(previousDays[0], "/what-is-lg-subscribe/", "lg subscribe คือ", 10, 9),
      row(recentDays[0], "/what-is-lg-subscribe/", "lg subscribe คือ", 30, 8),
      row(recentDays[1], "/what-is-lg-subscribe/", "ตัวแทนขาย lg subscribe", 500, 1),
      row(previousDays[0], "/faq/", "lg subscribe โทร", 40, 10),
      row(recentDays[0], "/faq/", "lg subscribe โทร", 20, 10),
      row(recentDays[0], "/products/lg-fx1414s2ka/", "fx1414s2ka", 50, 2),
      row(recentDays[0], "/products/lg-saq13a/", "แอร์ lg 12000 btu", 12, 14),
    ];
    const report = findSearchOpportunities([...previousDays, ...recentDays], rows);
    expect(report.state).toBe("ok");
    expect(report.opportunities.map((item) => item.path)).toEqual(["/what-is-lg-subscribe/", "/products/lg-saq13a/"]);
    expect(report.opportunities[0]).toMatchObject({ impressions: 30, previousImpressions: 10, lane: "category", position: 8 });
    expect(report.opportunities[1].lane).toBe("product");
  });

  it("reports a missing baseline as null, not zero", () => {
    const report = findSearchOpportunities(recentDays, [row(recentDays[3], "/faq/", "lg subscribe โทร", 8, 6)]);
    expect(report.state).toBe("no_baseline");
    expect(report.opportunities[0].previousImpressions).toBeNull();
  });
});

describe("buildWeeklySearchTotals", () => {
  it("counts covered days per Monday week and splits non-brand from generic", () => {
    const weeks = buildWeeklySearchTotals(
      [
        { date: day("2026-12-07"), clicks: 0, impressions: 18 },
        { date: day("2026-12-08"), clicks: 1, impressions: 29 },
      ],
      [
        { date: day("2026-12-07"), page: `${site}/`, query: "lg subscribe", clicks: 0, impressions: 10, position: 9 },
        { date: day("2026-12-08"), page: `${site}/`, query: "lgthailand-subscribe", clicks: 1, impressions: 2, position: 1 },
        { date: day("2026-12-08"), page: `${site}/`, query: "เช่าตู้เย็น lg", clicks: 0, impressions: 4, position: 12 },
        { date: day("2026-12-09"), page: `${site}/`, query: "เช่าทีวี", clicks: 0, impressions: 99, position: 12 },
      ],
    );
    expect(weeks).toEqual([
      {
        weekStart: "2026-12-07",
        daysCovered: 2,
        clicks: 1,
        impressions: 47,
        nonBrandClicks: 0,
        nonBrandImpressions: 14,
        genericClicks: 0,
        genericImpressions: 4,
      },
    ]);
  });
});

describe("evaluateWatchChanges", () => {
  const change: SeoPageChange = {
    id: "x",
    path: "/faq/",
    publishedOn: "2026-12-15",
    kinds: ["h1"],
    summary: "",
    expect: { h1Includes: "LG Subscribe" },
  };
  const before = days("2026-12-01", 14);
  const after = days("2026-12-16", 14);
  const pageRows = (impressionsBefore: number, impressionsAfter: number) => [
    ...before.map((date) => ({ date: day(date), page: `${site}/faq/`, clicks: 0, impressions: impressionsBefore })),
    ...after.map((date) => ({ date: day(date), page: `${site}/faq/`, clicks: 0, impressions: impressionsAfter })),
  ];

  it("shows not_published, waiting_for_data and watching while the after window fills", () => {
    expect(evaluateWatchChanges([change], before, [], new Map(), "2026-12-14")[0].state).toBe("not_published");
    expect(evaluateWatchChanges([change], before, [], new Map(), "2026-12-16")[0].state).toBe("waiting_for_data");
    expect(evaluateWatchChanges([change], [...before, ...after.slice(0, 3)], [], new Map(), "2026-12-21")[0].state).toBe("watching");
  });

  it("flags a drop of more than 30% for rollback and passes a stable page", () => {
    const synced = [...before, ...after];
    expect(evaluateWatchChanges([change], synced, pageRows(10, 5), new Map(), "2027-01-02")[0]).toMatchObject({
      state: "dropped",
      before: { impressions: 140, daysCovered: 14 },
      after: { impressions: 70, daysCovered: 14 },
    });
    expect(evaluateWatchChanges([change], synced, pageRows(10, 9), new Map(), "2027-01-02")[0].state).toBe("ok");
  });

  it("marks no_baseline when Google has no data before the change, and broken when the live check fails", () => {
    expect(evaluateWatchChanges([change], after, pageRows(0, 3), new Map(), "2027-01-02")[0].state).toBe("no_baseline");
    const checks = new Map([["/faq/", { checkedAt: day("2026-12-20"), httpStatus: 200, problems: ["H1 ไม่มี \"LG Subscribe\" แล้ว"] }]]);
    expect(evaluateWatchChanges([change], before, [], checks, "2026-12-20")[0].state).toBe("broken");
  });
});

describe("activeWatchChanges", () => {
  it("keeps changes from deploy day through 15 days later", () => {
    const change = { publishedOn: "2026-12-10" } as SeoPageChange;
    expect(activeWatchChanges("2026-12-09", [change])).toHaveLength(0);
    expect(activeWatchChanges("2026-12-25", [change])).toHaveLength(1);
    expect(activeWatchChanges("2026-12-26", [change])).toHaveLength(0);
  });
});

describe("page SEO signals", () => {
  const html = `<html><head><title>LG Subscribe คืออะไร &amp; คุ้มไหม</title>
    <meta name="description" content="อธิบาย"/><link rel="canonical" href="${site}/what-is-lg-subscribe/"/>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Article"},{"@type":["Organization"]}]}</script>
    </head><body><h1 class="x">LG Subscribe <span>คืออะไร</span></h1></body></html>`;

  it("parses title, meta, canonical, H1 and nested JSON-LD types", () => {
    expect(parsePageSeoSignals(html)).toEqual({
      title: "LG Subscribe คืออะไร & คุ้มไหม",
      description: "อธิบาย",
      canonical: `${site}/what-is-lg-subscribe/`,
      h1: "LG Subscribe คืออะไร",
      jsonLdTypes: ["Article", "Organization"],
    });
  });

  it("reports missing expectations, long titles and non-200 responses", () => {
    const signals = parsePageSeoSignals(html);
    const change = { path: "/what-is-lg-subscribe/", expect: { titleIncludes: "LG Subscribe คืออะไร", jsonLdTypes: ["Article"] } };
    expect(findPageSeoProblems(200, signals, change)).toEqual([]);
    expect(findPageSeoProblems(200, { ...signals, title: "ก".repeat(71), jsonLdTypes: [] }, change)).toEqual([
      "title ยาว 71 ตัวอักษร (เกิน 70)",
      'title ไม่มี "LG Subscribe คืออะไร" แล้ว',
      "JSON-LD Article หาย",
    ]);
    expect(findPageSeoProblems(404, signals, change)).toEqual(["หน้าไม่ตอบ 200 (ได้ 404)"]);
  });
});
