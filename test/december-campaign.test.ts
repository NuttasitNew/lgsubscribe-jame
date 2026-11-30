import { describe, expect, it, vi } from "vitest";
import { allProducts, catalogProducts } from "@/lib/catalog-products";
import { filterCatalogProducts } from "@/lib/catalog-search";
import { decSubscriptionCampaignProducts } from "@/lib/dec-subscription-campaign";
import ProductDetailPage, {
  generateStaticParams,
} from "@/feature/public/products/components/product-detail-page";
import sitemap from "@/app/sitemap";

vi.mock("@/feature/backoffice/seo/seo-article/server/public-blog-article.helper", () => ({
  listPublishedBlogArticlesForCachedPage: async () => [],
}));

// Absent from the December price list (withdrawn since November).
const removedModels = ["100QNED86BS", "DFC335HM", "DFC533FV", "GRAB", "BOUNCE"];

// Listed in December with December artwork (FX1414R2KA/S2KA new, GN-V389FQEF back).
const keptModels = ["FX1414R2KA", "FX1414S2KA", "GN-V389FQEF", "B52APGAM", "FV1413S2BA", "75QNED86BSA", "27GX704A-B", "STAGE301", "STAGE501", "100MRGB96BS"];

describe("December sales catalog", () => {
  it("publishes only the models still in the December price list", () => {
    expect(decSubscriptionCampaignProducts).toHaveLength(64);
    expect(catalogProducts).toHaveLength(65);
  });

  it.each(keptModels)("keeps %s listed and searchable", (model) => {
    expect(catalogProducts.find((item) => item.model === model)?.promotionImage).toMatch(/\/dec-2026\//);
    expect(filterCatalogProducts(model).some((item) => item.model === model)).toBe(true);
  });

  it.each(removedModels)("removes %s from listings, search, static detail routes and sitemap", async (model) => {
    expect(allProducts.some((product) => product.model === model)).toBe(false);
    // "GRAB" still finds the monitor bundle 32U889.GRAB, so check the exact model only.
    expect(filterCatalogProducts(model).some((item) => item.model === model)).toBe(false);
    const slug = `lg-${model.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    expect(generateStaticParams()).not.toContainEqual({ slug });
    expect((await sitemap()).some((entry) => entry.url.endsWith(`/products/${slug}/`))).toBe(false);
  });

  it.each(["lg-100qned86bs", "lg-dfc335hm"])("returns not-found for the removed product URL %s", async (slug) => {
    await expect(ProductDetailPage({ params: Promise.resolve({ slug }) })).rejects.toThrow();
  });

  it("uses the December prices", () => {
    const price = (model: string) => catalogProducts.find((product) => product.model === model)?.monthlyPrice;
    expect(price("FV1413S2BA")).toBe(499);
    expect(price("STAGE301")).toBe(199);
    expect(price("OLED55C6PSA")).toBe(1099);
    expect(price("MD19GQGA1S")).toBe(399);
    expect(price("FX1414R2KA")).toBe(699);
    expect(price("FX1414S2KA")).toBe(649);
  });
});
