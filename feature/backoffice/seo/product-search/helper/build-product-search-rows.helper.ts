import { productModelAliases, productSearchModel } from "@/lib/product-seo";
import type { Product } from "@/lib/site";
import type { ProductIndexState, ProductSearchQuery, ProductSearchRow } from "../type/product-search.type";

type IndexStatusInput = {
  path: string;
  verdict: string | null;
  coverageState: string | null;
  lastCrawlTime: Date | null;
  firstIndexedAt: Date | null;
  inspectedAt: Date;
  error: string | null;
};

type QueryRowInput = { date: Date; page: string; query: string; clicks: number; impressions: number; position: number };

const DAY_MS = 86400000;
const compact = (value: string) => value.toUpperCase().replace(/[\s._-]+/g, "");

/** @description คำค้นนี้มีชื่อรุ่นของสินค้าไหม — เทียบแบบตัดช่องว่าง/ขีด/จุด ("gc x257cmew" = "GC-X257CMEW") */
export const isModelQuery = (query: string, aliases: string[]) => {
  const normalized = compact(query);
  return aliases.some((alias) => normalized.includes(compact(alias.split(".")[0])));
};

const weightedPosition = (rows: QueryRowInput[]) => {
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  if (!impressions) return null;
  return rows.reduce((sum, row) => sum + row.position * row.impressions, 0) / impressions;
};

const toIndexState = (status: IndexStatusInput | undefined): ProductIndexState => {
  if (!status) return "unchecked";
  if (status.error && !status.verdict) return "error";
  return status.verdict === "PASS" ? "indexed" : "not_indexed";
};

/**
 * @description รวมสถานะ index + คำค้นจาก Search Console เป็นแถวต่อหน้าสินค้า
 * @logic
 * - จับคู่ query → หน้า ด้วย path ของ URL (GSC ส่ง URL เต็ม)
 * - อันดับชื่อรุ่น = ค่าเฉลี่ยถ่วง impressions ของคำที่มีชื่อรุ่น ในช่วง 7 วันล่าสุดที่มีข้อมูล เทียบกับ 7 วันก่อนหน้า
 * - เรียง: หน้าที่ยังไม่ index ขึ้นก่อน (ต้องจัดการก่อน) แล้วตาม impressions มากไปน้อย
 */
export const buildProductSearchRows = (
  products: Product[],
  statuses: IndexStatusInput[],
  queryRows: QueryRowInput[],
): ProductSearchRow[] => {
  const statusByPath = new Map(statuses.map((status) => [status.path, status]));
  const queriesByPath = new Map<string, QueryRowInput[]>();
  for (const row of queryRows) {
    const path = new URL(row.page).pathname;
    queriesByPath.set(path, [...(queriesByPath.get(path) ?? []), row]);
  }
  const latestDate = queryRows.reduce((max, row) => Math.max(max, row.date.getTime()), 0);

  const rows = products.map((product): ProductSearchRow => {
    const path = `/products/${product.slug}/`;
    const status = statusByPath.get(path);
    const aliases = productModelAliases(product);
    const pageRows = queriesByPath.get(path) ?? [];
    const modelRows = pageRows.filter((row) => isModelQuery(row.query, aliases));
    const recent = modelRows.filter((row) => latestDate - row.date.getTime() < 7 * DAY_MS);
    const previous = modelRows.filter((row) => {
      const age = latestDate - row.date.getTime();
      return age >= 7 * DAY_MS && age < 14 * DAY_MS;
    });

    const byQuery = new Map<string, QueryRowInput[]>();
    for (const row of pageRows) byQuery.set(row.query, [...(byQuery.get(row.query) ?? []), row]);
    const topQueries: ProductSearchQuery[] = [...byQuery.entries()]
      .map(([query, list]) => ({
        query,
        impressions: list.reduce((sum, row) => sum + row.impressions, 0),
        clicks: list.reduce((sum, row) => sum + row.clicks, 0),
        position: weightedPosition(list) ?? list[0].position,
        isModelQuery: isModelQuery(query, aliases),
      }))
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 5);

    return {
      slug: product.slug,
      path,
      model: productSearchModel(product),
      name: product.name,
      category: product.category,
      indexState: toIndexState(status),
      coverageState: status?.coverageState ?? null,
      lastCrawlTime: status?.lastCrawlTime?.toISOString() ?? null,
      firstIndexedAt: status?.firstIndexedAt?.toISOString() ?? null,
      inspectedAt: status?.inspectedAt.toISOString() ?? null,
      error: status?.error ?? null,
      impressions: pageRows.reduce((sum, row) => sum + row.impressions, 0),
      clicks: pageRows.reduce((sum, row) => sum + row.clicks, 0),
      modelPosition: weightedPosition(recent),
      modelPositionPrevious: weightedPosition(previous),
      topQueries,
    };
  });

  const order: Record<ProductIndexState, number> = { not_indexed: 0, error: 1, unchecked: 2, indexed: 3 };
  return rows.sort((a, b) => order[a.indexState] - order[b.indexState] || b.impressions - a.impressions);
};
