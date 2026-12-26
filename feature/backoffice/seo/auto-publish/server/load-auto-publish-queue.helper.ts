import "server-only";
import { SeoArticleStatus } from "@prisma/client";
import prisma from "@/lib/seo/prisma";
import { buildPublicBlogArticle } from "../../seo-article/server/public-blog-article.helper";
import { evaluateAutoPublishQueue } from "../helper/evaluate-auto-publish-queue.helper";
import { AUTO_PUBLISH_ACTOR } from "../constant/auto-publish.constant";
import type { AutoPublishQueueItem } from "../type/auto-publish.type";

const bangkokStartOfDay = (now: Date) =>
  new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now)}T00:00:00+07:00`);

/** @description ร่างทั้งหมดเรียงตามลำดับเผยแพร่ พร้อมเหตุผลที่ข้าม @used-by run-auto-publish.helper.ts, get-auto-publish-overview.action.ts */
export const loadAutoPublishQueue = async (now = new Date()): Promise<AutoPublishQueueItem[]> => {
  const drafts = await prisma.seoArticle.findMany({
    where: { status: SeoArticleStatus.DRAFT, deletedAt: null },
    select: {
      seoArticleId: true,
      slug: true,
      title: true,
      metaDescription: true,
      keywords: true,
      titleEn: true,
      metaDescriptionEn: true,
      keywordsEn: true,
      contentJson: true,
      contentJsonEn: true,
      contentUpdatedAt: true,
      createdAt: true,
      draftJson: true,
    },
  });
  if (drafts.length === 0) return [];

  const keywords = await prisma.seoKeyword.findMany({
    where: { seoArticleId: { in: drafts.map((draft) => draft.seoArticleId) } },
    select: { seoArticleId: true, priority: true },
  });
  const priority = new Map<number, number>();
  for (const keyword of keywords) {
    if (keyword.seoArticleId == null) continue;
    priority.set(keyword.seoArticleId, Math.max(priority.get(keyword.seoArticleId) ?? 0, keyword.priority));
  }

  return evaluateAutoPublishQueue(
    drafts,
    priority,
    (draft, publishedAt) => buildPublicBlogArticle({ ...draft, publishedAt }, now),
    now,
  );
};

/** @description จำนวนบทความที่ระบบเผยแพร่เองไปแล้ววันนี้ (เวลาไทย) — ใช้หักโควตา รันซ้ำวันเดียวกันจึงไม่เกิน */
export const countAutoPublishedToday = async (now = new Date()): Promise<number> =>
  prisma.seoArticle.count({
    where: {
      status: SeoArticleStatus.PUBLISHED,
      approvedBy: AUTO_PUBLISH_ACTOR,
      publishedAt: { gte: bangkokStartOfDay(now) },
    },
  });
