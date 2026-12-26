import "server-only";
import { SeoArticleStatus } from "@prisma/client";
import prisma from "@/lib/seo/prisma";
import { revalidateBlog } from "../../seo-article/server/public-blog-article.helper";
import { AUTO_PUBLISH_ACTOR, AUTO_PUBLISH_SETTING_ID } from "../constant/auto-publish.constant";
import type { AutoPublishRunResult } from "../type/auto-publish.type";
import { countAutoPublishedToday, loadAutoPublishQueue } from "./load-auto-publish-queue.helper";
import { readAutoPublishSetting } from "./read-auto-publish-setting";

/**
 * @description ทยอยเผยแพร่ร่างวันละ articlesPerDay เรื่องตามลำดับคิว
 * @logic
 * - ปิดอยู่ → ไม่แตะบทความ
 * - โควตาวันนี้ = articlesPerDay − ที่ระบบเผยแพร่ไปแล้ววันนี้ (เวลาไทย)
 * - เปลี่ยนสถานะด้วย updateMany ที่ยังเป็น DRAFT — คนกดปัดตก/เผยแพร่ระหว่างรันจะไม่ถูกทับ
 * - เก็บผลรอบล่าสุดไว้ในแถวตั้งค่าให้หน้าหลังบ้านแสดง
 * @invariant ไม่เผยแพร่บทความที่ evaluateAutoPublishQueue ให้เหตุผลข้าม
 * @used-by app/api/cron/seo-auto-publish/route.ts
 */
export const runAutoPublish = async (
  now = new Date(),
): Promise<AutoPublishRunResult & { enabled: boolean }> => {
  const setting = await readAutoPublishSetting();
  if (!setting.autoPublishEnabled) return { enabled: false, published: [], skipped: 0, quotaLeft: 0 };

  const quotaLeft = Math.max(0, setting.articlesPerDay - (await countAutoPublishedToday(now)));
  const queue = quotaLeft > 0 ? await loadAutoPublishQueue(now) : [];
  const ready = queue.filter((item) => item.blockedReason == null);

  const published: AutoPublishRunResult["published"] = [];
  for (const item of ready.slice(0, quotaLeft)) {
    const result = await prisma.seoArticle.updateMany({
      where: { seoArticleId: item.seoArticleId, status: SeoArticleStatus.DRAFT, deletedAt: null },
      data: { status: SeoArticleStatus.PUBLISHED, publishedAt: now, approvedBy: AUTO_PUBLISH_ACTOR },
    });
    if (result.count !== 1) continue;
    revalidateBlog(item.slug);
    published.push({ seoArticleId: item.seoArticleId, slug: item.slug, title: item.title });
  }

  const runResult: AutoPublishRunResult = {
    published,
    skipped: queue.length - ready.length,
    quotaLeft: quotaLeft - published.length,
  };
  await prisma.seoAutoPublishSetting.update({
    where: { id: AUTO_PUBLISH_SETTING_ID },
    data: { lastRunAt: now, lastRunResult: { ...runResult } },
  });
  return { enabled: true, ...runResult };
};
