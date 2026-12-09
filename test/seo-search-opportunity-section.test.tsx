import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeoSearchOpportunitySection } from "@/feature/backoffice/seo/search-opportunity/components/seo-search-opportunity-section";
import {
  buildWeeklySearchTotals,
  evaluateWatchChanges,
  findSearchOpportunities,
} from "@/feature/backoffice/seo/search-opportunity/helper/build-search-opportunity.helper";
import type { SeoPageChange } from "@/lib/seo/page-changes";

const site = "https://www.lgthailand-subscribe.com";
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const queryRows = [
  { date: day("2026-12-07"), page: `${site}/what-is-lg-subscribe/`, query: "lg subscribe", clicks: 0, impressions: 4, position: 8.8 },
  { date: day("2026-12-08"), page: `${site}/what-is-lg-subscribe/`, query: "lg subscribe", clicks: 0, impressions: 9, position: 8.6 },
  { date: day("2026-12-08"), page: `${site}/faq/`, query: "lg subscribe โทร", clicks: 0, impressions: 1, position: 9 },
];
const syncDays = [
  { date: day("2026-12-07"), clicks: 0, impressions: 18 },
  { date: day("2026-12-08"), clicks: 0, impressions: 29 },
];
const synced = ["2026-12-07", "2026-12-08"];
const seoPageChanges: SeoPageChange[] = [
  { id: "a", path: "/what-is-lg-subscribe/", publishedOn: "2026-12-10", kinds: ["title"], summary: "ย่อ title", expect: {} },
  { id: "b", path: "/faq/", publishedOn: "2026-12-10", kinds: ["h1"], summary: "H1 มีคำค้น", expect: {} },
];
const overview = {
  configured: true,
  lastSyncedDate: "2026-12-08",
  weekly: buildWeeklySearchTotals(syncDays, queryRows),
  report: findSearchOpportunities(synced, queryRows),
  watch: evaluateWatchChanges(seoPageChanges, synced, [], new Map(), "2026-12-09"),
};

vi.mock("@/feature/backoffice/seo/search-opportunity/tanstack/search-opportunity.query", () => ({
  useSearchOpportunityOverview: () => ({ data: overview, isLoading: false, error: null }),
  useSyncSiteSearchNow: () => ({ isPending: false, mutate: vi.fn() }),
}));

afterEach(() => cleanup());

describe("SeoSearchOpportunitySection", () => {
  it("labels incomplete data instead of showing it as a drop or as zero", () => {
    render(<SeoSearchOpportunitySection />);
    expect(screen.getByText("ข้อมูล 2/7 วัน")).toBeInTheDocument();
    expect(screen.getByText(/ข้อมูลช่วงล่าสุดยังไม่ครบ 14 วัน/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "/what-is-lg-subscribe/" })).toHaveLength(2);
    expect(screen.getAllByText("(ยังไม่มีข้อมูล)").length).toBeGreaterThan(0);
    expect(screen.getAllByText("รอ deploy")).toHaveLength(seoPageChanges.length);
  });
});
