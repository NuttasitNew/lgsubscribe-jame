export type SeoChangeKind = "title" | "meta_description" | "h1" | "json_ld" | "canonical" | "internal_link";

export type SeoPageChange = {
  /** ไม่ซ้ำ ใช้เป็น key — แนะนำ yyyy-mm-dd-path */
  id: string;
  path: string;
  /** วันที่ deploy ขึ้น production (เวลาไทย yyyy-MM-dd) — เริ่มนับ 14 วันจากวันถัดไป */
  publishedOn: string;
  kinds: SeoChangeKind[];
  summary: string;
  /** สิ่งที่ต้องยังอยู่บนหน้า live ตลอดช่วงติดตาม — หายเมื่อไหร่ขึ้นเตือน */
  expect: { titleIncludes?: string; h1Includes?: string; jsonLdTypes?: string[] };
};

/** จำนวนวันที่ติดตามหลังแก้ และใช้เป็นช่วงฐานก่อนแก้ */
export const WATCH_DAYS = 14;

/**
 * @description ทะเบียนการแก้ SEO แบบปลอดภัย (title/meta/H1/JSON-LD/canonical/internal link) ที่ต้องติดตามผล {@link WATCH_DAYS} วัน
 * @why ขั้น "คนกดเผยแพร่" ของ repo นี้คือ merge + deploy — ทะเบียนอยู่ใน git จึงรีวิวพร้อม diff ที่แก้หน้าได้ในที่เดียว
 *      ใส่ publishedOn เป็นวันที่ deploy จริง (ยังไม่ deploy = ยังไม่ต้องเพิ่ม หรือใส่วันคาดการณ์แล้วแก้ทีหลัง)
 * @invariant agent ห้ามแก้ robots.txt, ลบหน้า live หรือเพิ่ม tracking ที่ยังไม่ทดสอบผ่านทะเบียนนี้ — ทะเบียนนี้มีไว้สำหรับงานแก้ที่ย้อนกลับได้เท่านั้น
 * @usedBy app/api/cron/seo-index-sync/route.ts (เช็คหน้า live), feature/backoffice/seo/search-opportunity (เทียบก่อน/หลัง)
 */
export const seoPageChanges: SeoPageChange[] = [
  {
    id: "2026-12-09-what-is-lg-subscribe",
    path: "/what-is-lg-subscribe/",
    publishedOn: "2026-12-09",
    kinds: ["title"],
    summary:
      "title สั้นลงจาก 74 เป็น 59 ตัวอักษร (ตัด \"และเหมาะกับใคร\" ที่ไม่มีคนค้น) ให้ Google ไม่ตัดท้าย — หน้านี้อยู่อันดับ ~8.6 ของคำ \"lg subscribe\" / \"lg subscribe คือ\"",
    expect: { titleIncludes: "LG Subscribe คืออะไร", h1Includes: "LG Subscribe คืออะไร", jsonLdTypes: ["Article"] },
  },
  {
    id: "2026-12-09-faq",
    path: "/faq/",
    publishedOn: "2026-12-09",
    kinds: ["title", "h1"],
    summary:
      "H1 \"คำถามที่พบบ่อย\" → \"คำถามที่พบบ่อยเกี่ยวกับ LG Subscribe\" และ title ไม่ซ้ำคำ (\"FAQ LG Subscribe | คำถามที่พบบ่อย\" → \"คำถามที่พบบ่อย LG Subscribe\") — หน้านี้โผล่จากคำ \"lg subscribe ยกเลิกได้ไหม\", \"lg subscribe โทร\"",
    expect: { titleIncludes: "LG Subscribe", h1Includes: "LG Subscribe", jsonLdTypes: ["FAQPage"] },
  },
];
