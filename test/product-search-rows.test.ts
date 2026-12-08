import { describe, expect, it } from "vitest";
import { allProducts } from "@/lib/catalog-products";
import {
  buildProductSearchRows,
  isModelQuery,
} from "@/feature/backoffice/seo/product-search/helper/build-product-search-rows.helper";

const washer = allProducts.find((product) => product.model === "FX1414S2KA")!;
const fridge = allProducts.find((product) => product.model === "X257CMEW")!;
const page = (slug: string) => `https://www.lgthailand-subscribe.com/products/${slug}/`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("isModelQuery", () => {
  it("matches model searches regardless of spacing, dash or case", () => {
    expect(isModelQuery("fx1414s2ka lg", ["FX1414S2KA"])).toBe(true);
    expect(isModelQuery("gc x257cmew ราคา", ["GC-X257CMEW", "X257CMEW"])).toBe(true);
    expect(isModelQuery("เครื่องซักผ้า lg 14 kg", ["FX1414S2KA"])).toBe(false);
  });
});

describe("buildProductSearchRows", () => {
  it("puts pages Google has not indexed first and computes the model rank trend", () => {
    const rows = buildProductSearchRows(
      [washer, fridge],
      [
        { path: `/products/${washer.slug}/`, verdict: "PASS", coverageState: "Submitted and indexed", lastCrawlTime: null, firstIndexedAt: day("2026-12-01"), inspectedAt: day("2026-12-08"), error: null },
        { path: `/products/${fridge.slug}/`, verdict: "NEUTRAL", coverageState: "Crawled - currently not indexed", lastCrawlTime: null, firstIndexedAt: null, inspectedAt: day("2026-12-08"), error: null },
      ],
      [
        { date: day("2026-12-05"), page: page(washer.slug), query: "fx1414s2ka lg", clicks: 2, impressions: 30, position: 6 },
        { date: day("2026-12-05"), page: page(washer.slug), query: "เครื่องซักผ้า 14 กก", clicks: 0, impressions: 100, position: 40 },
        { date: day("2026-11-27"), page: page(washer.slug), query: "fx1414s2ka", clicks: 0, impressions: 10, position: 15 },
      ],
    );

    expect(rows.map((row) => row.model)).toEqual(["GC-X257CMEW", "FX1414S2KA"]);
    const washerRow = rows[1];
    expect(washerRow.indexState).toBe("indexed");
    expect(washerRow.modelPosition).toBe(6);
    expect(washerRow.modelPositionPrevious).toBe(15);
    expect(washerRow.impressions).toBe(140);
    expect(washerRow.topQueries[0]).toMatchObject({ query: "เครื่องซักผ้า 14 กก", isModelQuery: false });
    expect(rows[0].indexState).toBe("not_indexed");
    expect(rows[0].modelPosition).toBeNull();
  });
});
