import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProductSearchOverview } from "@/feature/backoffice/seo/product-search/type/product-search.type";

const overview: ProductSearchOverview = {
  configured: false,
  lastInspectedAt: "2026-12-08T02:45:00.000Z",
  lastQueryDate: "2026-12-05",
  coverage: [
    { date: "2026-12-07", totalUrls: 78, indexedUrls: 8, productUrls: 65, productIndexed: 0 },
    { date: "2026-12-08", totalUrls: 78, indexedUrls: 10, productUrls: 65, productIndexed: 2 },
  ],
  rows: [
    {
      slug: "lg-fx1414s2ka",
      path: "/products/lg-fx1414s2ka/",
      model: "FX1414S2KA",
      name: "เครื่องซักผ้าฝาหน้า",
      category: "เครื่องซักผ้าและอบผ้า",
      indexState: "not_indexed",
      coverageState: "Crawled - currently not indexed",
      lastCrawlTime: "2026-12-01T00:00:00.000Z",
      firstIndexedAt: null,
      inspectedAt: "2026-12-08T02:45:00.000Z",
      error: null,
      impressions: 0,
      clicks: 0,
      modelPosition: null,
      modelPositionPrevious: null,
      topQueries: [],
    },
    {
      slug: "lg-gc-x257cmew",
      path: "/products/lg-x257cmew/",
      model: "GC-X257CMEW",
      name: "ตู้เย็น",
      category: "ตู้เย็น",
      indexState: "indexed",
      coverageState: "Submitted and indexed",
      lastCrawlTime: null,
      firstIndexedAt: "2026-12-08T02:45:00.000Z",
      inspectedAt: "2026-12-08T02:45:00.000Z",
      error: null,
      impressions: 40,
      clicks: 3,
      modelPosition: 8.2,
      modelPositionPrevious: 12,
      topQueries: [{ query: "gc x257cmew ราคา", impressions: 40, clicks: 3, position: 8.2, isModelQuery: true }],
    },
  ],
};

vi.mock("@/feature/backoffice/seo/product-search/tanstack/product-search.query", () => ({
  useProductSearchOverview: () => ({ data: overview, isLoading: false, error: null }),
  useSyncProductSearchNow: () => ({ mutate: vi.fn(), isPending: false }),
}));

const { SeoProductSearchSection } = await import(
  "@/feature/backoffice/seo/product-search/components/seo-product-search-section"
);

describe("SeoProductSearchSection", () => {
  it("shows index coverage, the setup warning and per-model rank", () => {
    render(<SeoProductSearchSection />);
    expect(screen.getByText("หน้าสินค้าบน Google")).toBeTruthy();
    expect(screen.getByText(/ยังไม่ได้เชื่อม Google Search Console/)).toBeTruthy();
    expect(screen.getByText("ยังไม่อยู่บน Google")).toBeTruthy();
    expect(screen.getByText("Crawled - currently not indexed")).toBeTruthy();
    expect(screen.getByText("8.2")).toBeTruthy();
    expect(screen.getByText("gc x257cmew ราคา")).toBeTruthy();
  });
});
