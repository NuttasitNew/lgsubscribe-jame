import "server-only";
import sitemap from "@/app/sitemap";
import prisma from "@/lib/seo/prisma";
import { gscInspectUrl } from "./client";
import { thaiDateMinusDays } from "./sync-search-queries.helper";

const CONCURRENCY = 4;

export interface SyncPageIndexResult {
  inspected: number;
  indexed: number;
  productUrls: number;
  productIndexed: number;
  errors: string[];
}

/** @description หน้าสินค้ารายรุ่น (ไม่รวม /products/ ที่เป็นหน้ารวม) */
export const isProductDetailPath = (path: string) => /^\/products\/[^/]+\/$/.test(path);

/**
 * @description ตรวจสถานะ index ของทุก URL ใน sitemap ผ่าน URL Inspection API แล้วบันทึกสถานะล่าสุด + สรุปรายวัน
 * @logic
 * - URL มาจาก app/sitemap.ts ตัวเดียวกับที่ส่งให้ Google — เพิ่มหน้าใหม่ใน sitemap แล้วถูกติดตามเอง
 * - ยิงทีละ {@link CONCURRENCY} URL (โควตา 600 ครั้ง/นาที, 2,000 ครั้ง/วัน)
 * - verdict PASS = index แล้ว · firstIndexedAt บันทึกครั้งแรกที่ PASS ใช้วัดว่าแก้หน้าแล้วกี่วันถึงติด
 * - URL หนึ่งพังไม่ล้มทั้งรอบ — เก็บ error ไว้ในแถวนั้นและในผลลัพธ์
 * @usedBy app/api/cron/seo-index-sync/route.ts, feature/backoffice/seo/product-search/server/sync-product-search-now.action.ts
 */
export const syncPageIndexStatus = async (): Promise<SyncPageIndexResult> => {
  const entries = await sitemap();
  const urls = [...new Set(entries.map((entry) => entry.url))];
  const existing = await prisma.seoPageIndexStatus.findMany({
    where: { url: { in: urls } },
    select: { url: true, firstIndexedAt: true },
  });
  const firstIndexed = new Map(existing.map((row) => [row.url, row.firstIndexedAt]));
  const errors: string[] = [];
  const passed = new Set<string>();

  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    await Promise.all(
      urls.slice(i, i + CONCURRENCY).map(async (url) => {
        const path = new URL(url).pathname;
        const inspectedAt = new Date();
        try {
          const result = await gscInspectUrl(url);
          const isIndexed = result.verdict === "PASS";
          if (isIndexed) passed.add(url);
          const data = {
            path,
            ...result,
            lastCrawlTime: result.lastCrawlTime ? new Date(result.lastCrawlTime) : null,
            firstIndexedAt: firstIndexed.get(url) ?? (isIndexed ? inspectedAt : null),
            error: null,
            inspectedAt,
          };
          await prisma.seoPageIndexStatus.upsert({ where: { url }, create: { url, ...data }, update: data });
        } catch (error) {
          const message = error instanceof Error ? error.message : "unknown";
          errors.push(`${path}: ${message}`);
          await prisma.seoPageIndexStatus.upsert({
            where: { url },
            create: { url, path, error: message, inspectedAt },
            update: { error: message, inspectedAt },
          });
        }
      }),
    );
  }

  const productUrls = urls.filter((url) => isProductDetailPath(new URL(url).pathname));
  const summary = {
    totalUrls: urls.length,
    indexedUrls: passed.size,
    productUrls: productUrls.length,
    productIndexed: productUrls.filter((url) => passed.has(url)).length,
    syncedAt: new Date(),
  };
  const date = new Date(thaiDateMinusDays(0));
  await prisma.seoIndexCoverageDaily.upsert({ where: { date }, create: { date, ...summary }, update: summary });

  return {
    inspected: urls.length,
    indexed: summary.indexedUrls,
    productUrls: summary.productUrls,
    productIndexed: summary.productIndexed,
    errors,
  };
};
