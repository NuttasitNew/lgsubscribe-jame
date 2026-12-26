/**
 * Unit Tests สำหรับ evaluate-auto-publish-queue.helper.ts และ auto-publish-setting-schema.ts
 *
 * @logic ที่ต้อง verify:
 * - ลำดับ: priority ของคำค้นมาก → น้อย (ไม่ผูกคำค้น = 0) แล้วร่างเก่าก่อน
 * - ข้ามเมื่อมีงานแก้ค้าง / ไม่มีรูปปก / มีคำต้องห้าม / หน้าเว็บประกอบไม่ผ่าน และบอกเหตุผล
 * - จำนวนต่อวันต้องอยู่ในช่วง 1..AUTO_PUBLISH_MAX_PER_DAY
 *
 * @related
 * - ทดสอบ: {@link @/feature/backoffice/seo/auto-publish/helper/evaluate-auto-publish-queue.helper.ts}
 */
import { describe, expect, it } from "vitest";
import { AUTO_PUBLISH_MAX_PER_DAY } from "@/feature/backoffice/seo/auto-publish/constant/auto-publish.constant";
import { autoPublishSettingInputSchema } from "@/feature/backoffice/seo/auto-publish/helper/auto-publish-setting-schema";
import {
  evaluateAutoPublishQueue,
  type AutoPublishDraft,
} from "@/feature/backoffice/seo/auto-publish/helper/evaluate-auto-publish-queue.helper";
import type { BuildHurryWebBlogFileResult } from "@/feature/backoffice/seo/seo-article/server/build-hurry-web-blog-file.helper";
import { SEO_ARTICLE_BLOCK_VERSION } from "@/feature/backoffice/seo/seo-article/type/seo-article-block.type";

const content = (over: Record<string, unknown> = {}) => ({
  version: SEO_ARTICLE_BLOCK_VERSION,
  category: "careTips",
  coverImage: "https://cdn.example.com/cover.webp",
  coverImageAlt: "ปก",
  blocks: [
    { id: "b1", type: "heading", level: 2, runs: [{ text: "เริ่มต้น" }] },
    { id: "b2", type: "paragraph", runs: [{ text: "เนื้อหาบทความ" }] },
  ],
  faq: [],
  ...over,
});

const draft = (id: number, over: Partial<AutoPublishDraft> = {}): AutoPublishDraft => ({
  seoArticleId: id,
  slug: `article-${id}`,
  title: `บทความ ${id}`,
  metaDescription: "คำอธิบาย",
  keywords: [],
  titleEn: null,
  metaDescriptionEn: null,
  keywordsEn: [],
  contentJson: content(),
  contentJsonEn: null,
  contentUpdatedAt: new Date("2026-12-01T00:00:00Z"),
  createdAt: new Date(`2026-12-0${id}T00:00:00Z`),
  draftJson: null,
  ...over,
});

const pagePasses = (): BuildHurryWebBlogFileResult => ({ success: true, data: {} as never });

describe("evaluateAutoPublishQueue", () => {
  it("เรียง priority คำค้นมากก่อน แล้วร่างเก่าก่อน", () => {
    const queue = evaluateAutoPublishQueue(
      [draft(3), draft(1), draft(2), draft(4)],
      new Map([
        [4, 5],
        [2, 5],
      ]),
      pagePasses,
    );
    expect(queue.map((item) => item.seoArticleId)).toEqual([2, 4, 1, 3]);
    expect(queue.every((item) => item.blockedReason == null)).toBe(true);
  });

  it("ข้ามร่างที่มีการแก้ค้าง", () => {
    const [item] = evaluateAutoPublishQueue([draft(1, { draftJson: { any: 1 } })], new Map(), pagePasses);
    expect(item.blockedReason).toBe("มีการแก้ที่ยังไม่บันทึก");
  });

  it("ข้ามร่างที่ไม่มีรูปปก", () => {
    const [item] = evaluateAutoPublishQueue(
      [draft(1, { contentJson: content({ coverImage: undefined }) })],
      new Map(),
      pagePasses,
    );
    expect(item.blockedReason).toBe("ยังไม่มีรูปปก");
  });

  it("ข้ามร่างที่มีคำต้องห้าม (maxCount 0)", () => {
    const blocks = [{ id: "b1", type: "paragraph", runs: [{ text: "เว็บนี้ไม่ใช่เว็บไซต์ทางการของ LG" }] }];
    const [item] = evaluateAutoPublishQueue(
      [draft(1, { contentJson: content({ blocks }) })],
      new Map(),
      pagePasses,
    );
    expect(item.blockedReason).toContain("ไม่ใช่เว็บไซต์ทางการ");
  });

  it("ข้ามร่างที่หน้าเว็บประกอบไม่ผ่าน", () => {
    const [item] = evaluateAutoPublishQueue([draft(1)], new Map(), () => ({
      success: false,
      detail: "slug: ผิด",
    }));
    expect(item.blockedReason).toBe("หน้าเว็บไม่ผ่านการตรวจ: slug: ผิด");
  });
});

describe("autoPublishSettingInputSchema", () => {
  const base = { autoPublishEnabled: true, dailyDraftEnabled: false, revision: 1 };

  it("รับ 1..เพดาน", () => {
    expect(autoPublishSettingInputSchema.safeParse({ ...base, articlesPerDay: 1 }).success).toBe(true);
    expect(
      autoPublishSettingInputSchema.safeParse({ ...base, articlesPerDay: AUTO_PUBLISH_MAX_PER_DAY }).success,
    ).toBe(true);
  });

  it("ปฏิเสธ 0, เกินเพดาน และทศนิยม", () => {
    for (const articlesPerDay of [0, AUTO_PUBLISH_MAX_PER_DAY + 1, 1.5]) {
      expect(autoPublishSettingInputSchema.safeParse({ ...base, articlesPerDay }).success).toBe(false);
    }
  });
});
