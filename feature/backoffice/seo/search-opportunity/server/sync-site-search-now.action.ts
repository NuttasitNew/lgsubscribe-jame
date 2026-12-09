"use server";

import { isGscConfigured } from "@/lib/gsc/client";
import { syncSiteSearch } from "@/lib/gsc/sync-site-search.helper";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { requireSeoManager } from "../../keyword-research/server/require-seo-manager.helper";

/**
 * @description ดึง Search Console ทั้งเว็บทันที (helper ตัวเดียวกับ cron 02:30 น.)
 * @access seo.manage
 * @why ใช้ครั้งแรกหลัง deploy ให้มีข้อมูลย้อนหลังทันที ไม่ต้องรอรอบ cron
 */
export const syncSiteSearchNow = async (): Promise<ResponsePatternType<{ days: number }>> => {
  const auth = await requireSeoManager();
  if (!auth.ok) return auth.status === 401 ? ResponsePattern.unauthorized(auth.message) : ResponsePattern.forbidden(auth.message);
  if (!isGscConfigured()) {
    return ResponsePattern.badRequest(
      "[SEO-SITE-NOW-01] ยังไม่ได้เชื่อม Search Console — ต้องตั้ง GSC_CLIENT_EMAIL / GSC_PRIVATE_KEY / GSC_SITE_URL ก่อน",
    );
  }
  try {
    const result = await syncSiteSearch();
    return ResponsePattern.ok(`ดึงข้อมูล ${result.startDate} ถึง ${result.endDate} แล้ว (${result.queryRows} แถวคำค้น)`, {
      days: result.days,
    });
  } catch (error) {
    return ResponsePattern.error(`[SEO-SITE-NOW-02] ${error instanceof Error ? error.message : "unknown error"}`);
  }
};
