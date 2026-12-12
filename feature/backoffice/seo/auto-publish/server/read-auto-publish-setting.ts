import "server-only";
import prisma from "@/lib/seo/prisma";
import { AUTO_PUBLISH_DEFAULTS, AUTO_PUBLISH_SETTING_ID } from "../constant/auto-publish.constant";
import type { AutoPublishSetting } from "../type/auto-publish.type";

/**
 * @description ค่าตั้งการทยอยเผยแพร่ + การเขียนร่างรายวัน
 * @logic ไม่มีแถว = {@link AUTO_PUBLISH_DEFAULTS} (revision 0) ; DB error โยนต่อ ไม่ fallback เงียบ
 * @used-by run-auto-publish.helper.ts, queue-daily-keyword-articles.helper.ts, get-auto-publish-overview.action.ts
 */
export const readAutoPublishSetting = async (): Promise<AutoPublishSetting> => {
  const row = await prisma.seoAutoPublishSetting.findUnique({ where: { id: AUTO_PUBLISH_SETTING_ID } });
  if (!row) return { ...AUTO_PUBLISH_DEFAULTS, revision: 0, updatedBy: null, updatedAt: null };
  return {
    autoPublishEnabled: row.autoPublishEnabled,
    articlesPerDay: row.articlesPerDay,
    dailyDraftEnabled: row.dailyDraftEnabled,
    revision: row.revision,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
};
