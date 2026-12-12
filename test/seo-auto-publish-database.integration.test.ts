// @vitest-environment node
import { randomUUID } from "node:crypto";
import { SeoArticleStatus } from "@prisma/client";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/seo/prisma", async () => {
  const { getPrisma } = await import("@/lib/db/prisma");
  return {
    default: new Proxy(
      {},
      {
        get(_target, key) {
          if (key === "seoKeyword") return { findMany: async () => [] };
          const client = getPrisma();
          const value = Reflect.get(client, key, client);
          return typeof value === "function" ? value.bind(client) : value;
        },
      },
    ),
  };
});

const enabled = process.env.RUN_SEO_AUTO_PUBLISH_INTEGRATION === "true";

/**
 * @why รันบน dev DB เท่านั้น (DATABASE_ENV=development) — สร้างร่างทดสอบ 3 เรื่อง (เก่าสุดในกลุ่มที่ไม่ผูกคำค้น)
 *      ร่างอื่นใน dev DB ที่อยู่หน้าคิวจะถูกเผยแพร่ระหว่างเทสต์ จึงเก็บสถานะเดิมไว้แล้วคืนให้หลังจบ พร้อมลบร่างทดสอบและคืนค่าตั้ง
 * @why ตาราง SeoKeyword ของ dev DB เป็นโครงของงานทดลองอีกสาย (ไม่มี seoArticleId/priority) จึงตอบคำค้นว่างแทน
 *      — การเรียงตาม priority คุมด้วย unit test ของ evaluateAutoPublishQueue
 */
describe.skipIf(!enabled)("seo auto publish on the development database", () => {
  const tag = randomUUID().slice(0, 8);
  const now = new Date("2040-01-01T02:00:00Z");
  let restore: (() => Promise<void>) | null = null;

  afterAll(async () => {
    await restore?.();
  });

  it("เผยแพร่ตามโควตารายวัน ข้ามเรื่องที่ไม่ผ่าน และรันซ้ำวันเดียวกันไม่เกินโควตา", async () => {
    if (process.env.DATABASE_ENV !== "development") throw new Error("Only a development database is allowed");
    const { getPrisma } = await import("@/lib/db/prisma");
    const { runAutoPublish } =
      await import("@/feature/backoffice/seo/auto-publish/server/run-auto-publish.helper");
    const { loadAutoPublishQueue } =
      await import("@/feature/backoffice/seo/auto-publish/server/load-auto-publish-queue.helper");
    const { AUTO_PUBLISH_ACTOR, AUTO_PUBLISH_SETTING_ID } =
      await import("@/feature/backoffice/seo/auto-publish/constant/auto-publish.constant");
    const prisma = getPrisma();

    const before = await prisma.seoAutoPublishSetting.findUnique({ where: { id: AUTO_PUBLISH_SETTING_ID } });
    const draftsBefore = await prisma.seoArticle.findMany({
      where: { status: SeoArticleStatus.DRAFT, deletedAt: null },
      select: { seoArticleId: true, publishedAt: true, approvedBy: true },
    });
    const createdIds: number[] = [];
    restore = async () => {
      await prisma.seoArticle.deleteMany({ where: { seoArticleId: { in: createdIds } } });
      for (const draft of draftsBefore) {
        await prisma.seoArticle.updateMany({
          where: { seoArticleId: draft.seoArticleId, approvedBy: AUTO_PUBLISH_ACTOR },
          data: {
            status: SeoArticleStatus.DRAFT,
            publishedAt: draft.publishedAt,
            approvedBy: draft.approvedBy,
          },
        });
      }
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
    const make = async (suffix: string, contentJson: object, createdAt: string) => {
      const article = await prisma.seoArticle.create({
        data: {
          slug: `zz-auto-publish-${tag}-${suffix}`,
          title: `ทดสอบทยอยเผยแพร่ ${suffix}`,
          metaDescription: "ทดสอบ",
          keywords: ["ทดสอบ"],
          contentJson,
          sourceDate: "2040-01-01",
          sourceTopics: [],
          aiModel: "test",
          createdAt: new Date(createdAt),
        },
      });
      createdIds.push(article.seoArticleId);
      return article;
    };
    const noCover = await make("no-cover", content(), "1990-01-01T00:00:00Z");
    const first = await make("first", content("https://cdn.example.com/a.webp"), "1990-01-02T00:00:00Z");
    const second = await make("second", content("https://cdn.example.com/b.webp"), "1990-01-03T00:00:00Z");

    const queue = await loadAutoPublishQueue(now);
    expect(queue.find((item) => item.seoArticleId === noCover.seoArticleId)?.blockedReason).toBe(
      "ยังไม่มีรูปปก",
    );
    const ready = queue.filter((item) => item.blockedReason == null).map((item) => item.seoArticleId);
    expect(queue.find((item) => item.seoArticleId === first.seoArticleId)?.blockedReason).toBeNull();
    const firstIndex = ready.indexOf(first.seoArticleId);
    expect(ready[firstIndex + 1]).toBe(second.seoArticleId);
    const perDay = firstIndex + 1;

    await prisma.seoAutoPublishSetting.upsert({
      where: { id: AUTO_PUBLISH_SETTING_ID },
      create: {
        id: AUTO_PUBLISH_SETTING_ID,
        autoPublishEnabled: true,
        articlesPerDay: perDay,
        dailyDraftEnabled: false,
        updatedBy: "integration-test",
      },
      update: { autoPublishEnabled: true, articlesPerDay: perDay },
    });

    const run1 = await runAutoPublish(now);
    expect(run1.published.map((item) => item.seoArticleId)).toEqual(ready.slice(0, perDay));

    const run2 = await runAutoPublish(new Date(now.getTime() + 60_000));
    expect(run2.published).toEqual([]);

    const rows = await prisma.seoArticle.findMany({
      where: { seoArticleId: { in: createdIds } },
      select: { seoArticleId: true, status: true, approvedBy: true },
    });
    const byId = new Map(rows.map((row) => [row.seoArticleId, row]));
    expect(byId.get(first.seoArticleId)).toMatchObject({
      status: SeoArticleStatus.PUBLISHED,
      approvedBy: AUTO_PUBLISH_ACTOR,
    });
    expect(byId.get(noCover.seoArticleId)?.status).toBe(SeoArticleStatus.DRAFT);
    expect(byId.get(second.seoArticleId)?.status).toBe(SeoArticleStatus.DRAFT);

    const run3 = await runAutoPublish(new Date("2040-01-02T02:00:00Z"));
    expect(run3.published[0]?.seoArticleId).toBe(second.seoArticleId);
    const setting = await prisma.seoAutoPublishSetting.findUniqueOrThrow({
      where: { id: AUTO_PUBLISH_SETTING_ID },
    });
    expect(setting.lastRunAt?.toISOString()).toBe("2040-01-02T02:00:00.000Z");
  });
});
