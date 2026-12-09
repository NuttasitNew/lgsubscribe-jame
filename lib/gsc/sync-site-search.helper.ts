import "server-only";
import prisma from "@/lib/seo/prisma";
import { gscSearchAnalytics, type GscQueryRow } from "./client";
import { FINAL_DATA_LAG_DAYS, thaiDateMinusDays } from "./sync-search-queries.helper";

/** ตารางยังว่าง → ขอย้อนหลังสูงสุดที่ใช้วิเคราะห์ (2 ช่วง × 14 วัน + เผื่อ) — Google คืนเท่าที่มี */
const BACKFILL_DAYS = 90;
/** รอบปกติดึงซ้ำ 7 วัน เผื่อ Google ปรับค่าย้อนหลัง */
const DEFAULT_DAYS = 7;
const PAGE_SIZE = 25000;

export interface SyncSiteSearchResult {
  startDate: string;
  endDate: string;
  pageRows: number;
  queryRows: number;
  days: number;
}

const fetchAll = async (startDate: string, endDate: string, dimensions: ("date" | "page" | "query")[]) => {
  const rows: GscQueryRow[] = [];
  for (let startRow = 0; ; startRow += PAGE_SIZE) {
    const page = await gscSearchAnalytics({ startDate, endDate, dimensions, rowLimit: PAGE_SIZE, startRow });
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
};

/** @description ทุกวันในช่วง [startDate, endDate] รูปแบบ yyyy-MM-dd */
export const dateKeysBetween = (startDate: string, endDate: string): string[] => {
  const keys: string[] = [];
  for (let time = Date.parse(`${startDate}T00:00:00Z`); time <= Date.parse(`${endDate}T00:00:00Z`); time += 86400000) {
    keys.push(new Date(time).toISOString().slice(0, 10));
  }
  return keys;
};

/**
 * @description ดึง Search Console ทั้งเว็บ (ทุกหน้า ไม่กรอง path) ลง 3 ตาราง: query × page × วัน, ยอดรวมรายหน้า × วัน และวันที่ sync ครบแล้ว
 * @logic
 * - ข้อมูล dataState=final ถึงวันนี้ − {@link FINAL_DATA_LAG_DAYS} · ตารางว่าง → ย้อนหลัง {@link BACKFILL_DAYS} วัน
 * - SeoSitePageDaily ขอ dimensions [date,page] แยก เพราะ Google ตัดคำค้นที่คนค้นน้อยทิ้งจากแถว query — ยอดรายหน้าจึงต้องมาจากคนละ request
 * - SeoSiteSyncDay เขียนทุกวันในช่วง แม้วันนั้นไม่มีแถว → รายงานแยก "ยังไม่มีข้อมูล" (ไม่มีแถว sync) ออกจาก "ไม่มีคนเห็นจริง" (มีแถว sync ยอด 0)
 * - รอบ backfill แรกนับเฉพาะวันตั้งแต่วันแรกที่ Google มีข้อมูล — property เพิ่งเพิ่มจะไม่มีประวัติก่อนหน้า ห้ามนับวันเหล่านั้นเป็น 0
 * - idempotent: ลบช่วงวันเดิมแล้วเขียนใหม่ใน transaction เดียว
 * @invariant ห้ามสร้างแถว SeoSiteSyncDay ให้วันที่ยังไม่ final — รายงานใช้แถวนี้ตัดสินว่าข้อมูลครบ (No silent zeroes)
 * @usedBy app/api/cron/seo-gsc-sync/route.ts, feature/backoffice/seo/search-opportunity/server/sync-site-search-now.action.ts
 */
export const syncSiteSearch = async (params?: { startDate?: string; endDate?: string }): Promise<SyncSiteSearchResult> => {
  const hasRows = (await prisma.seoSiteSyncDay.findFirst({ select: { date: true } })) !== null;
  const endDate = params?.endDate || thaiDateMinusDays(FINAL_DATA_LAG_DAYS);
  const startDate =
    params?.startDate || thaiDateMinusDays(FINAL_DATA_LAG_DAYS + (hasRows ? DEFAULT_DAYS : BACKFILL_DAYS) - 1);

  const [pageRows, queryRows] = await Promise.all([
    fetchAll(startDate, endDate, ["date", "page"]),
    fetchAll(startDate, endDate, ["date", "page", "query"]),
  ]);

  const syncedAt = new Date();
  const firstDataDay = pageRows.reduce<string | null>((min, row) => (!min || row.keys[0] < min ? row.keys[0] : min), null);
  const days = dateKeysBetween(startDate, endDate).filter((day) => hasRows || (firstDataDay !== null && day >= firstDataDay));
  const totals = new Map(days.map((day) => [day, { pageRows: 0, queryRows: 0, clicks: 0, impressions: 0 }]));
  for (const row of pageRows) {
    const total = totals.get(row.keys[0]);
    if (!total) continue;
    total.pageRows++;
    total.clicks += row.clicks;
    total.impressions += row.impressions;
  }
  for (const row of queryRows) {
    const total = totals.get(row.keys[0]);
    if (total) total.queryRows++;
  }

  const range = { gte: new Date(startDate), lte: new Date(endDate) };
  await prisma.$transaction([
    prisma.seoSitePageDaily.deleteMany({ where: { date: range } }),
    prisma.seoSiteQueryDaily.deleteMany({ where: { date: range } }),
    prisma.seoSiteSyncDay.deleteMany({ where: { date: range } }),
    prisma.seoSitePageDaily.createMany({
      data: pageRows.map((row) => ({
        date: new Date(row.keys[0]),
        page: row.keys[1],
        clicks: row.clicks,
        impressions: row.impressions,
        position: row.position,
        syncedAt,
      })),
    }),
    prisma.seoSiteQueryDaily.createMany({
      data: queryRows.map((row) => ({
        date: new Date(row.keys[0]),
        page: row.keys[1],
        query: row.keys[2],
        clicks: row.clicks,
        impressions: row.impressions,
        position: row.position,
        syncedAt,
      })),
    }),
    prisma.seoSiteSyncDay.createMany({
      data: [...totals].map(([day, total]) => ({ date: new Date(day), ...total, syncedAt })),
    }),
  ]);

  return { startDate, endDate, pageRows: pageRows.length, queryRows: queryRows.length, days: days.length };
};
