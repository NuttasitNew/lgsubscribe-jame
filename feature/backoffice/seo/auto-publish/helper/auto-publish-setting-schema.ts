import { z } from "zod";
import { AUTO_PUBLISH_MAX_PER_DAY } from "../constant/auto-publish.constant";

export const autoPublishSettingInputSchema = z.object({
  autoPublishEnabled: z.boolean(),
  articlesPerDay: z
    .number()
    .int("จำนวนต่อวันต้องเป็นจำนวนเต็ม")
    .min(1, "อย่างน้อยวันละ 1 เรื่อง")
    .max(AUTO_PUBLISH_MAX_PER_DAY, `ไม่เกินวันละ ${AUTO_PUBLISH_MAX_PER_DAY} เรื่อง`),
  dailyDraftEnabled: z.boolean(),
  revision: z.number().int().min(0),
});

export type AutoPublishSettingInput = z.infer<typeof autoPublishSettingInputSchema>;
