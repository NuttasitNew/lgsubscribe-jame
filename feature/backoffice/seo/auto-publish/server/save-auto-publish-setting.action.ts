"use server";
import { cookies } from "next/headers";
import { verifyByToken } from "@/lib/seo/auth";
import { ResponsePattern, type ResponsePatternType } from "@/lib/seo/helper/response-pattern";
import { fileLogger } from "@/lib/seo/logger";
import prisma from "@/lib/seo/prisma";
import { AUTO_PUBLISH_SETTING_ID } from "../constant/auto-publish.constant";
import { autoPublishSettingInputSchema } from "../helper/auto-publish-setting-schema";
import type { AutoPublishSetting } from "../type/auto-publish.type";

/**
 * @description บันทึกค่าตั้งการทยอยเผยแพร่ + การเขียนร่างรายวัน พร้อมแถวประวัติ
 * @access super-admin
 * @logic compare revision ใน transaction กันเขียนทับคนอื่น ; ทุกครั้งที่บันทึกเพิ่ม SeoAutoPublishSettingAudit
 * @used-by useSaveAutoPublishSetting
 */
export const saveAutoPublishSetting = async (
  input: unknown,
): Promise<ResponsePatternType<AutoPublishSetting>> => {
  const token = (await cookies()).get("lg_backoffice_session")?.value;
  if (!token) return ResponsePattern.unauthorized("กรุณาเข้าสู่ระบบ");
  let user;
  try {
    user = await verifyByToken(token);
  } catch {
    return ResponsePattern.unauthorized("กรุณาเข้าสู่ระบบใหม่");
  }
  if (user.role !== "SUPER_ADMIN") return ResponsePattern.forbidden("เฉพาะผู้ดูแลระบบสูงสุด");
  const actor = user.name || "unknown";
  const log = fileLogger.session("บันทึกการทยอยเผยแพร่", { type: "U", userName: actor });
  try {
    const parsed = autoPublishSettingInputSchema.safeParse(input);
    if (!parsed.success) return ResponsePattern.validationError(parsed.error.issues[0].message);
    const { revision, ...values } = parsed.data;
    const row = await prisma.$transaction(async (tx) => {
      if (revision === 0) {
        await tx.seoAutoPublishSetting.create({
          data: { id: AUTO_PUBLISH_SETTING_ID, ...values, updatedBy: actor },
        });
      } else {
        const result = await tx.seoAutoPublishSetting.updateMany({
          where: { id: AUTO_PUBLISH_SETTING_ID, revision },
          data: { ...values, revision: { increment: 1 }, updatedBy: actor },
        });
        if (result.count !== 1) throw new Error("AUTO_PUBLISH_CONFLICT");
      }
      await tx.seoAutoPublishSettingAudit.create({ data: { ...values, changedBy: actor } });
      return tx.seoAutoPublishSetting.findUniqueOrThrow({ where: { id: AUTO_PUBLISH_SETTING_ID } });
    });
    log.end({ result: `revision:${row.revision}` });
    return ResponsePattern.ok("บันทึกการตั้งค่าแล้ว", {
      ...values,
      revision: row.revision,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt.toISOString(),
    });
  } catch (error) {
    log.error(error instanceof Error ? error.message : "Unknown");
    if (
      (error instanceof Error && error.message === "AUTO_PUBLISH_CONFLICT") ||
      (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
    )
      return ResponsePattern.error("มีผู้แก้การตั้งค่านี้แล้ว กรุณาโหลดหน้าใหม่ก่อนบันทึก");
    return ResponsePattern.error("บันทึกไม่สำเร็จ กรุณาลองใหม่");
  } finally {
    log.end();
  }
};
