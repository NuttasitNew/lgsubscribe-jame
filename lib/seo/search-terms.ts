/**
 * @description คำค้นที่หมายถึง "เว็บเรา" โดยตรง (โดเมน, รหัสตัวแทน, LINE, ชื่อผู้ดูแล) — คนค้นแบบนี้รู้จักเราอยู่แล้ว ไม่ใช่ผลงาน SEO
 * @why ตัดออกก่อนหาโอกาส/วัดผล ไม่งั้นยอดดูดีเกินจริง (แนวคิด self-driving SEO) — คำว่า "LG Subscribe" ไม่นับเป็นแบรนด์เรา
 *      เพราะเป็นชื่อบริการของ LG ที่แข่งกับ lg.com และตัวแทนรายอื่น จึงแยกไว้เป็นกลุ่ม program
 */
const OWN_BRAND_PATTERN =
  /(lg\s*-?\s*thailand\s*-?\s*subscri|lgthailand|lgf\s*-?\s*216232|@\s*lgsubscribe|lgsubscribe\s*\.\s*th|ตัวแทน(ขาย)?\s*(lg|แอลจี|แอล\s*จี)|นภัสกร)/i;

/** ชื่อบริการ LG Subscribe รวมคำสะกดผิดที่พบบ่อย (subcribe, subscibe, ซับสไครบ์, ซัปสคลิป) */
const PROGRAM_PATTERN = /(lg|แอลจี|แอล\s*จี)\s*-?\s*(s[ua]b?s?c?r?[iy]b|ซั[บป]\s*ส)/i;

export type SearchTermGroup = "brand" | "program" | "generic";

/**
 * @description จัดกลุ่มคำค้น: brand = หาเว็บเราโดยตรง · program = ค้นบริการ LG Subscribe · generic = คำทั่วไป/ชื่อรุ่น/ปัญหา
 * @usedBy lib/seo, feature/backoffice/seo/search-opportunity
 */
export const classifySearchTerm = (query: string): SearchTermGroup => {
  const text = query.replace(/["'“”]/g, " ").trim();
  if (OWN_BRAND_PATTERN.test(text)) return "brand";
  if (PROGRAM_PATTERN.test(text)) return "program";
  return "generic";
};

export const isOwnBrandQuery = (query: string) => classifySearchTerm(query) === "brand";
