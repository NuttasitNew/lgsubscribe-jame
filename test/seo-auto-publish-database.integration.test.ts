// @vitest-environment node
import { randomUUID } from "node:crypto";
import { SeoArticleStatus } from "@prisma/client";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const enabled = process.env.RUN_SEO_AUTO_PUBLISH_INTEGRATION === "true";

/**
 * @why รันบน dev DB เท่านั้น (DATABASE_ENV=development) — สร้างร่างทดสอบ 3 เรื่องผูกคำค้น priority สูงให้อยู่หัวคิว
 *      แล้วลบทิ้งพร้อมคืนค่าตั้งเดิมหลังจบ
 */
describe.skipIf(!enabled)("seo auto publish on the development database", () => {
  const tag = randomUUID().slice(0, 8);
  const now = new Date("2040-01-01T02:00:00Z");
  const createdIds: number[] = [];
  let restore: (() => Promise<void>) | null = null;

  afterAll(async () => {
    await restore?.();
  });

  it("เผยแพร่ตามโควตารายวัน ข้ามเรื่องที่ไม่ผ่าน และรันซ้ำวันเดียวกันไม่เกินโควตา", async () => {
    if (process.env.DATABASE_ENV !== "development") throw new Error("Only a development database is allowed");
    const { getPrisma } = await import("@/lib/db/prisma");
    const { runAutoPublish } =
      await import("@/feature/backoffice/seo/auto-publish/server/run-auto-publish.helper");
    const { readAutoPublishSetting } =
      await import("@/feature/backoffice/seo/auto-publish/server/read-auto-publish-setting");
    const { AUTO_PUBLISH_ACTOR, AUTO_PUBLISH_SETTING_ID } =
      await import("@/feature/backoffice/seo/auto-publish/constant/auto-publish.constant");
    const prisma = getPrisma();

    const before = await prisma.seoAutoPublishSetting.findUnique({ where: { id: AUTO_PUBLISH_SETTING_ID } });
    const keywordIds: number[] = [];
    restore = async () => {
      await prisma.seoKeyword.deleteMany({ where: { seoKeywordId: { in: keywordIds } } });
      await prisma.seoArticle.deleteMany({ where: { seoArticleId: { in: createdIds } } });
      if (before) {
        await prisma.seoAutoPublishSetting.update({
          where: { id: AUTO_PUBLISH_SETTING_ID },
          data: {
            autoPublishEnabled: before.autoPublishEnabled,
            articlesPerDay: before.articlesPerDay,
            dailyDraftEnabled: before.dailyDraftEnabled,
            lastRunAt: before.lastRunAt,
            lastRunResult: before.lastRunResult ?? undefined,
          },
        });
      } else {
        await prisma.seoAutoPublishSetting.deleteMany({ where: { id: AUTO_PUBLISH_SETTING_ID } });
      }
    };

    await prisma.seoAutoPublishSetting.upsert({
      where: { id: AUTO_PUBLISH_SETTING_ID },
      create: {
        id: AUTO_PUBLISH_SETTING_ID,
        autoPublishEnabled: true,
        articlesPerDay: 1,
        dailyDraftEnabled: false,
        updatedBy: "integration-test",
      },
      update: { autoPublishEnabled: true, articlesPerDay: 1 },
    });
    expect((await readAutoPublishSetting()).articlesPerDay).toBe(1);

    const content = (coverImage?: string) => ({
      version: 2,
      category: "careTips",
      ...(coverImage ? { coverImage, coverImageAlt: "ปก" } : {}),
      blocks: [
        { id: "b1", type: "heading", level: 2, runs: [{ text: "หัวข้อ" }] },
        { id: "b2", type: "paragraph", runs: [{ text: "เนื้อหาทดสอบ" }] },
      ],
      faq: [],
    });
    const make = (suffix: string, contentJson: object, createdAt: string) =>
      prisma.seoArticle.create({
        data: {
          slug: `zz-auto-publish-${tag}-${suffix}`,
          title: `ทดสอบทยอยเผยแพร่ ${suffix}`,
          metaDescription: "ทดสอบ",
          keywords: [],
          contentJson,
          sourceDate: "2040-01-01",
          sourceTopics: [],
          aiModel: "test",
          createdAt: new Date(createdAt),
        },
      });
    const noCover = await make("no-cover", content(), "2000-01-01T00:00:00Z");
    const first = await make("first", content("https://cdn.example.com/a.webp"), "2000-01-02T00:00:00Z");
    const second = await make("second", content("https://cdn.example.com/b.webp"), "2000-01-03T00:00:00Z");
    createdIds.push(noCover.seoArticleId, first.seoArticleId, second.seoArticleId);
    for (const article of [noCover, first, second]) {
      const keyword = await prisma.seoKeyword.create({
        data: {
          keyword: `zz-auto-publish-${tag}-${article.seoArticleId}`,
          intent: "informational",
          priority: 99,
          seoArticleId: article.seoArticleId,
          createdBy: "integration-test",
        },
      });
      keywordIds.push(keyword.seoKeywordId);
    }

    const run1 = await runAutoPublish(now);
    expect(run1.published.map((item) => item.seoArticleId)).toEqual([first.seoArticleId]);

    const run2 = await runAutoPublish(new Date(now.getTime() + 60_000));
    expect(run2.published).toEqual([]);

    const rows = await prisma.seoArticle.findMany({
      where: { seoArticleId: { in: createdIds } },
      select: { seoArticleId: true, status: true, approvedBy: true, publishedAt: true },
    });
    const byId = new Map(rows.map((row) => [row.seoArticleId, row]));
    expect(byId.get(first.seoArticleId)).toMatchObject({
      status: SeoArticleStatus.PUBLISHED,
      approvedBy: AUTO_PUBLISH_ACTOR,
    });
    expect(byId.get(noCover.seoArticleId)?.status).toBe(SeoArticleStatus.DRAFT);
    expect(byId.get(second.seoArticleId)?.status).toBe(SeoArticleStatus.DRAFT);

    const run3 = await runAutoPublish(new Date("2040-01-02T02:00:00Z"));
    expect(run3.published.map((item) => item.seoArticleId)).toEqual([second.seoArticleId]);
    const setting = await prisma.seoAutoPublishSetting.findUniqueOrThrow({
      where: { id: AUTO_PUBLISH_SETTING_ID },
    });
    expect(setting.lastRunAt?.toISOString()).toBe("2040-01-02T02:00:00.000Z");
  });
});
