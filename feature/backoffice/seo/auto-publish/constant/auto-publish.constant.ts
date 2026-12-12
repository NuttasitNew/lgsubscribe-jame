import type { AutoPublishSettingValues } from "../type/auto-publish.type";

export const AUTO_PUBLISH_SETTING_ID = "default";

/** ผู้เผยแพร่ที่บันทึกใน SeoArticle.approvedBy — ใช้นับโควตารายวันด้วย ห้ามเปลี่ยนโดยไม่ย้ายข้อมูลเก่า */
export const AUTO_PUBLISH_ACTOR = "ระบบ (ทยอยเผยแพร่)";

/** เพดานกันพิมพ์ผิด (เช่น 50) แล้วปล่อยร่างทั้งคลังในวันเดียว */
export const AUTO_PUBLISH_MAX_PER_DAY = 10;

/** ค่าเมื่อยังไม่มีแถวตั้งค่า = พฤติกรรมเดิมของระบบ (ไม่เผยแพร่เอง, เขียนร่างรายวัน) */
export const AUTO_PUBLISH_DEFAULTS: AutoPublishSettingValues = {
  autoPublishEnabled: false,
  articlesPerDay: 2,
  dailyDraftEnabled: true,
};
