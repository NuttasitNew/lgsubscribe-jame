import "server-only";
import prisma from "@/lib/seo/prisma";
import { gscSearchAnalytics, type GscQueryRow } from "./client";
import { FINAL_DATA_LAG_DAYS, thaiDateMinusDays } from "./sync-search-queries.helper";

/** ครั้งแรกดึงย้อนหลังให้เห็นจุดตั้งต้น */
const BACKFILL_DAYS = 28;
/** รอบปกติดึงซ้ำ 7 วัน เผื่อ Google ปรับค่าย้อนหลัง */
const DEFAULT_DAYS = 7;
const PAGE_SIZE = 25000;

export interface SyncProductQueriesResult {
  startDate: string;
  endDate: string;
  rows: number;
}

/**
 * @description ดึงคำค้นทุกคำที่ทำให้หน้า /products/ โผล่บน Google (query × page × วัน) ลง SeoProductQueryDaily
 * @logic
 * - 1 request ต่อหน้า 25,000 แถว (filter page contains "/products/") — ได้คำชื่อรุ่นทุกแบบ ("fx1414s2ka ราคา", "gc x257cmew") โดยไม่ต้องกำหนดคำล่วงหน้า
 * - idempotent: ลบช่วงวันเดิมแล้วเขียนใหม่ใน transaction เดียว
 * - ตารางยังว่าง → ย้อนหลัง {@link BACKFILL_DAYS} วัน
 * @why หน้าหลังบ้านจับคู่ query กับรุ่นด้วย productModelAliases (lib/product-seo.ts) เพื่อดูอันดับคำค้นชื่อรุ่นรายหน้า
 * @usedBy app/api/cron/seo-index-sync/route.ts, feature/backoffice/seo/product-search/server/sync-product-search-now.action.ts
 */
export const syncProductQueries = async (): Promise<SyncProductQueriesResult> => {
  const hasRows = (await prisma.seoProductQueryDaily.findFirst({ select: { id: true } })) !== null;
  const days = hasRows ? DEFAULT_DAYS : BACKFILL_DAYS;
  const endDate = thaiDateMinusDays(FINAL_DATA_LAG_DAYS);
  const startDate = thaiDateMinusDays(FINAL_DATA_LAG_DAYS + days - 1);

  const rows: GscQueryRow[] = [];
  for (let startRow = 0; ; startRow += PAGE_SIZE) {
    const page = await gscSearchAnalytics({
      startDate,
      endDate,
      dimensions: ["date", "page", "query"],
      dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "contains", expression: "/products/" }] }],
      rowLimit: PAGE_SIZE,
      startRow,
    });
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  const syncedAt = new Date();
  await prisma.$transaction([
    prisma.seoProductQueryDaily.deleteMany({ where: { date: { gte: new Date(startDate), lte: new Date(endDate) } } }),
    prisma.seoProductQueryDaily.createMany({
      data: rows.map((row) => {
        const [date, page, query] = row.keys;
        return {
          date: new Date(date),
          page,
          query,
          clicks: row.clicks,
          impressions: row.impressions,
          position: row.position,
          syncedAt,
        };
      }),
      skipDuplicates: true,
    }),
  ]);

  return { startDate, endDate, rows: rows.length };
};
