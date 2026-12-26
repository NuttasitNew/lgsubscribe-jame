import type { SeoArticle } from "@prisma/client";
import { findBannedPhrases } from "../../seo-article/server/detect-ai-tone-signals.helper";
import { normalizeArticleContent } from "../../seo-article/helper/normalize-article-content.helper";
import type { BuildHurryWebBlogFileResult } from "../../seo-article/server/build-hurry-web-blog-file.helper";
import type { AutoPublishQueueItem } from "../type/auto-publish.type";

export type AutoPublishDraft = Pick<
  SeoArticle,
  | "seoArticleId"
  | "slug"
  | "title"
  | "metaDescription"
  | "keywords"
  | "titleEn"
  | "metaDescriptionEn"
  | "keywordsEn"
  | "contentJson"
  | "contentJsonEn"
  | "contentUpdatedAt"
  | "createdAt"
  | "draftJson"
>;

/**
 * @description เรียงร่างตามลำดับที่จะเผยแพร่ แล้วบอกว่าเรื่องไหนระบบปล่อยเองได้ เรื่องไหนต้องรอคน
 * @logic
 * - ลำดับ: priority ของคำค้นที่บทความเล่น (มาก → น้อย, ไม่ผูกคำค้น = 0) แล้วร่างเก่าก่อน
 * - ข้ามถ้า: มีงานแก้ค้าง (draftJson) / เนื้อหาไม่มีรูปปก / มีสำนวนต้องห้าม / หน้าเว็บประกอบไม่ผ่าน
 * @invariant ตรวจหน้าเว็บด้วยตัวเดียวกับปุ่มเผยแพร่และหน้า /blog (ส่งเข้ามาทาง buildPage) — ผ่านที่นี่ = แสดงผลได้จริง
 * @used-by {@link ../server/run-auto-publish.helper.ts}, {@link ../server/get-auto-publish-overview.action.ts}
 */
export const evaluateAutoPublishQueue = (
  drafts: AutoPublishDraft[],
  keywordPriority: Map<number, number>,
  buildPage: (draft: AutoPublishDraft, publishedAt: Date) => BuildHurryWebBlogFileResult,
  now = new Date(),
): AutoPublishQueueItem[] =>
  [...drafts]
    .sort(
      (a, b) =>
        (keywordPriority.get(b.seoArticleId) ?? 0) - (keywordPriority.get(a.seoArticleId) ?? 0) ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.seoArticleId - b.seoArticleId,
    )
    .map((draft) => ({
      seoArticleId: draft.seoArticleId,
      slug: draft.slug,
      title: draft.title,
      createdAt: draft.createdAt.toISOString(),
      blockedReason: findBlockedReason(draft, buildPage, now),
    }));

const findBlockedReason = (
  draft: AutoPublishDraft,
  buildPage: (draft: AutoPublishDraft, publishedAt: Date) => BuildHurryWebBlogFileResult,
  now: Date,
): string | null => {
  if (draft.draftJson != null) return "มีการแก้ที่ยังไม่บันทึก";
  const content = normalizeArticleContent(draft.contentJson);
  if (!content.success) return `เนื้อหาอ่านไม่ได้: ${content.detail}`;
  if (!content.content.coverImage) return "ยังไม่มีรูปปก";
  const banned = findBannedPhrases(content.content.blocks);
  if (banned.length > 0) return `มีคำต้องห้าม: ${banned.map((phrase) => `"${phrase}"`).join(", ")}`;
  const page = buildPage(draft, now);
  if (!page.success) return `หน้าเว็บไม่ผ่านการตรวจ: ${page.detail}`;
  return null;
};
