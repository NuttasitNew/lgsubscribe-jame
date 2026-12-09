"use server";

import prisma from "@/lib/seo/prisma";
import { isGscConfigured } from "@/lib/gsc/client";
import { thaiDateMinusDays } from "@/lib/gsc/sync-search-queries.helper";
import { seoPageChanges, WATCH_DAYS } from "@/lib/seo/page-changes";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { requireSeoManager } from "../../keyword-research/server/require-seo-manager.helper";
import {
  addDays,
  buildWeeklySearchTotals,
  evaluateWatchChanges,
  findSearchOpportunities,
  toDateKey,
} from "../helper/build-search-opportunity.helper";
import type { SearchOpportunityOverview } from "../type/search-opportunity.type";

/** รายสัปดาห์ย้อนหลัง 12 สัปดาห์ + ช่วงหาโอกาส 28 วันอยู่ในนี้แล้ว */
const QUERY_HISTORY_DAYS = 84;

/**
 * @description ภาพรวม "โอกาสจาก Google": ยอดรายสัปดาห์ (แยกคำค้นแบรนด์), หน้าอันดับ 4–15 ที่ impressions เพิ่ม, และสถานะติดตามผลการแก้ 14 วัน
 * @access seo.manage
 * @logic อ่านตารางที่ cron seo-gsc-sync / seo-index-sync เขียนไว้ ไม่ยิง Google จากหน้านี้
 */
export const findSearchOpportunityOverview = async (): Promise<ResponsePatternType<SearchOpportunityOverview>> => {
  const auth = await requireSeoManager();
  if (!auth.ok) return auth.status === 401 ? ResponsePattern.unauthorized(auth.message) : ResponsePattern.forbidden(auth.message);

  const today = thaiDateMinusDays(0);
  const since = new Date(addDays(today, -QUERY_HISTORY_DAYS));
  const watchPaths = [...new Set(seoPageChanges.map((change) => change.path))];
  const earliestChange = seoPageChanges.reduce((min, change) => (change.publishedOn < min ? change.publishedOn : min), today);
  const pageSince = new Date(addDays(earliestChange, -WATCH_DAYS));

  const [syncDays, queryRows, pageRows, checks] = await Promise.all([
    prisma.seoSiteSyncDay.findMany({ where: { date: { gte: since } }, orderBy: { date: "asc" } }),
    prisma.seoSiteQueryDaily.findMany({
      where: { date: { gte: since } },
      select: { date: true, page: true, query: true, clicks: true, impressions: true, position: true },
    }),
    prisma.seoSitePageDaily.findMany({
      where: { date: { gte: pageSince } },
      select: { date: true, page: true, clicks: true, impressions: true },
    }),
    prisma.seoPageWatchCheck.findMany({
      where: { path: { in: watchPaths } },
      orderBy: { checkedAt: "desc" },
      distinct: ["path"],
      select: { path: true, checkedAt: true, httpStatus: true, problems: true },
    }),
  ]);

  const syncedDays = syncDays.map((row) => toDateKey(row.date));
  return ResponsePattern.ok("ok", {
    configured: isGscConfigured(),
    lastSyncedDate: syncedDays.at(-1) ?? null,
    weekly: buildWeeklySearchTotals(syncDays, queryRows),
    report: findSearchOpportunities(syncedDays, queryRows),
    watch: evaluateWatchChanges(seoPageChanges, syncedDays, pageRows, new Map(checks.map((check) => [check.path, check])), today),
  });
};
