"use server";

import prisma from "@/lib/seo/prisma";
import { allProducts } from "@/lib/catalog-products";
import { isGscConfigured } from "@/lib/gsc/client";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { requireSeoManager } from "../../keyword-research/server/require-seo-manager.helper";
import { buildProductSearchRows } from "../helper/build-product-search-rows.helper";
import type { ProductSearchOverview } from "../type/product-search.type";

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

/**
 * @description ภาพรวมหน้าสินค้าบน Google: กราฟจำนวนหน้าที่ index + ตารางรายรุ่น (สถานะ index, อันดับคำค้นชื่อรุ่น, คำค้นที่พามา)
 * @access seo.manage
 * @logic อ่าน 3 ตารางที่ cron seo-index-sync เขียนไว้ ครั้งเดียวต่อการเปิดหน้า (ไม่ยิง Google จากหน้านี้)
 */
export const findProductSearchOverview = async (): Promise<ResponsePatternType<ProductSearchOverview>> => {
  const auth = await requireSeoManager();
  if (!auth.ok) return auth.status === 401 ? ResponsePattern.unauthorized(auth.message) : ResponsePattern.forbidden(auth.message);

  const since = new Date(Date.now() - 31 * 86400000);
  const [coverage, statuses, queryRows] = await Promise.all([
    prisma.seoIndexCoverageDaily.findMany({ orderBy: { date: "asc" }, take: 120 }),
    prisma.seoPageIndexStatus.findMany({ where: { path: { startsWith: "/products/" } } }),
    prisma.seoProductQueryDaily.findMany({ where: { date: { gte: since } } }),
  ]);

  const lastInspected = statuses.reduce<Date | null>((max, row) => (!max || row.inspectedAt > max ? row.inspectedAt : max), null);
  const lastQuery = queryRows.reduce<Date | null>((max, row) => (!max || row.date > max ? row.date : max), null);

  return ResponsePattern.ok("ok", {
    configured: isGscConfigured(),
    lastInspectedAt: lastInspected?.toISOString() ?? null,
    lastQueryDate: lastQuery ? toDateKey(lastQuery) : null,
    coverage: coverage.slice(-60).map((row) => ({
      date: toDateKey(row.date),
      totalUrls: row.totalUrls,
      indexedUrls: row.indexedUrls,
      productUrls: row.productUrls,
      productIndexed: row.productIndexed,
    })),
    rows: buildProductSearchRows(allProducts, statuses, queryRows),
  });
};
