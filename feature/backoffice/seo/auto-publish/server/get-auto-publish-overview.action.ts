"use server";
import { cookies } from "next/headers";
import { verifyByToken } from "@/lib/seo/auth";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { fileLogger } from "@/lib/seo/logger";
import prisma from "@/lib/seo/prisma";
import { AUTO_PUBLISH_SETTING_ID } from "../constant/auto-publish.constant";
import type { AutoPublishOverview, AutoPublishRunResult } from "../type/auto-publish.type";
import { countAutoPublishedToday, loadAutoPublishQueue } from "./load-auto-publish-queue.helper";
import { readAutoPublishSetting } from "./read-auto-publish-setting";

const HISTORY_LIMIT = 10;

/** @description ค่าตั้ง + คิวร่างที่จะเผยแพร่ + ผลรอบล่าสุด + ประวัติการแก้ @access super-admin @used-by useAutoPublishOverview */
export const getAutoPublishOverview = async (): Promise<ResponsePatternType<AutoPublishOverview>> => {
  const token = (await cookies()).get("lg_backoffice_session")?.value;
  if (!token) return ResponsePattern.unauthorized("กรุณาเข้าสู่ระบบ");
  let user;
  try {
    user = await verifyByToken(token);
  } catch {
    return ResponsePattern.unauthorized("กรุณาเข้าสู่ระบบใหม่");
  }
  if (user.role !== "SUPER_ADMIN") return ResponsePattern.forbidden("เฉพาะผู้ดูแลระบบสูงสุด");
  const log = fileLogger.session("อ่านการทยอยเผยแพร่", { type: "R", userName: user.name || "unknown" });
  try {
    const [setting, publishedToday, queue, row, history] = await Promise.all([
      readAutoPublishSetting(),
      countAutoPublishedToday(),
      loadAutoPublishQueue(),
      prisma.seoAutoPublishSetting.findUnique({
        where: { id: AUTO_PUBLISH_SETTING_ID },
        select: { lastRunAt: true, lastRunResult: true },
      }),
      prisma.seoAutoPublishSettingAudit.findMany({ orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT }),
    ]);
    return ResponsePattern.ok("โหลดการทยอยเผยแพร่แล้ว", {
      setting,
      publishedToday,
      queue,
      lastRunAt: row?.lastRunAt?.toISOString() ?? null,
      lastRunResult: (row?.lastRunResult as AutoPublishRunResult | null | undefined) ?? null,
      history: history.map((entry) => ({
        autoPublishEnabled: entry.autoPublishEnabled,
        articlesPerDay: entry.articlesPerDay,
        dailyDraftEnabled: entry.dailyDraftEnabled,
        changedBy: entry.changedBy,
        createdAt: entry.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    log.error(error instanceof Error ? error.message : "Unknown");
    return ResponsePattern.error("โหลดการทยอยเผยแพร่ไม่สำเร็จ กรุณาลองใหม่");
  } finally {
    log.end();
  }
};
