"use server";

import { isGscConfigured } from "@/lib/gsc/client";
import { syncPageIndexStatus } from "@/lib/gsc/sync-page-index.helper";
import { syncProductQueries } from "@/lib/gsc/sync-product-queries.helper";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { requireSeoManager } from "../../keyword-research/server/require-seo-manager.helper";

/**
 * @description กดตรวจสถานะ index + ดึงคำค้นหน้าสินค้าทันที (helper ตัวเดียวกับ cron 02:45 น.)
 * @access seo.manage
 * @why ใช้หลังกด Request indexing ใน Search Console หรือหลังแก้หน้า — ไม่ต้องรอรอบ cron
 */
export const syncProductSearchNow = async (): Promise<ResponsePatternType<{ indexed: number; inspected: number }>> => {
  const auth = await requireSeoManager();
  if (!auth.ok) return auth.status === 401 ? ResponsePattern.unauthorized(auth.message) : ResponsePattern.forbidden(auth.message);
  if (!isGscConfigured()) {
    return ResponsePattern.badRequest(
      "[SEO-INDEX-NOW-01] ยังไม่ได้เชื่อม Search Console — ต้องตั้ง GSC_CLIENT_EMAIL / GSC_PRIVATE_KEY / GSC_SITE_URL ก่อน",
    );
  }
  try {
    const index = await syncPageIndexStatus();
    await syncProductQueries();
    const errorNote = index.errors.length ? ` (ตรวจไม่สำเร็จ ${index.errors.length} หน้า)` : "";
    return ResponsePattern.ok(`Google index แล้ว ${index.indexed}/${index.inspected} หน้า${errorNote}`, {
      indexed: index.indexed,
      inspected: index.inspected,
    });
  } catch (error) {
    return ResponsePattern.error(`[SEO-INDEX-NOW-02] ${error instanceof Error ? error.message : "unknown error"}`);
  }
};
