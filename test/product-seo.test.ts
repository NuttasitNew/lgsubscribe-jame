import { describe, expect, it } from "vitest";
import { allProducts } from "@/lib/catalog-products";
import {
  buildProductSeoDescription,
  buildProductSeoHeading,
  buildProductSeoTitle,
  productModelAliases,
  productSearchModel,
} from "@/lib/product-seo";

const find = (model: string) => {
  const product = allProducts.find((item) => item.model === model);
  if (!product) throw new Error(`missing ${model}`);
  return product;
};

describe("product SEO titles", () => {
  it("starts every title with LG + the searchable model code and stays short", () => {
    for (const product of allProducts) {
      const title = buildProductSeoTitle(product);
      expect(title.startsWith(`LG ${productSearchModel(product)}`)).toBe(true);
      expect(title.length).toBeLessThanOrEqual(80);
    }
  });

  it("uses the official prefix for refrigerators and keeps the short code as alias", () => {
    const fridge = find("X257CMEW");
    expect(productSearchModel(fridge)).toBe("GC-X257CMEW");
    expect(productModelAliases(fridge)).toEqual(expect.arrayContaining(["GC-X257CMEW", "X257CMEW", "GC X257CMEW"]));
  });

  it("builds the FX1414S2KA title without repeating the model", () => {
    const washer = find("FX1414S2KA");
    const title = buildProductSeoTitle(washer);
    expect(title).toMatch(/^LG FX1414S2KA เครื่องซักผ้าฝาหน้า/);
    expect(title.match(/FX1414S2KA/g)).toHaveLength(1);
    expect(buildProductSeoHeading(washer)).not.toContain("ผ่อน");
    expect(buildProductSeoDescription(washer)).toContain("FX1414S2KA.AEBPETH");
  });
});
