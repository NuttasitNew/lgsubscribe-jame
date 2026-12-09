import type { SeoPageChange } from "./page-changes";

export type PageSeoSignals = {
  title: string | null;
  description: string | null;
  canonical: string | null;
  h1: string | null;
  jsonLdTypes: string[];
};

/** title ยาวกว่านี้ Google มักตัดท้ายในผลค้นหา (ภาษาไทยกว้างต่อตัวน้อยกว่าอังกฤษ จึงเผื่อจาก 60) */
export const TITLE_MAX_LENGTH = 70;

const decode = (value: string) =>
  value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

const attribute = (tag: string, name: string) => {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`, "i"));
  return match ? decode(match[1]) : null;
};

const collectTypes = (value: unknown, types: Set<string>) => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectTypes(item, types));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "@type") [child].flat().forEach((type) => typeof type === "string" && types.add(type));
    else collectTypes(child, types);
  }
};

/**
 * @description อ่าน title / meta description / canonical / H1 / ชนิด JSON-LD จาก HTML ของหน้า live
 * @usedBy lib/seo/page-watch-check.helper.ts
 */
export const parsePageSeoSignals = (html: string): PageSeoSignals => {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const description = html.match(/<meta[^>]+name="description"[^>]*>/i);
  const canonical = html.match(/<link[^>]+rel="canonical"[^>]*>/i);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const types = new Set<string>();
  for (const block of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectTypes(JSON.parse(block[1]), types);
    } catch {
      types.add("(invalid-json)");
    }
  }
  return {
    title: title ? decode(title[1]) : null,
    description: description ? attribute(description[0], "content") : null,
    canonical: canonical ? attribute(canonical[0], "href") : null,
    h1: h1 ? decode(h1[1].replace(/<[^>]+>/g, "")).trim() : null,
    jsonLdTypes: [...types].sort(),
  };
};

/**
 * @description รายการปัญหาที่ต้องเตือนของหน้าที่อยู่ในช่วงติดตาม (ภาษาไทย อ่านในหลังบ้านได้เลย)
 * @logic ไม่ตอบ 200, title/meta/canonical หาย, title มีขึ้นบรรทัดหรือยาวเกิน {@link TITLE_MAX_LENGTH}, canonical ไม่ชี้ตัวเอง, ข้อความ/JSON-LD ที่คาดไว้หาย
 */
export const findPageSeoProblems = (
  httpStatus: number,
  signals: PageSeoSignals,
  change: Pick<SeoPageChange, "path" | "expect">,
): string[] => {
  if (httpStatus !== 200) return [`หน้าไม่ตอบ 200 (ได้ ${httpStatus})`];
  const problems: string[] = [];
  if (!signals.title) problems.push("ไม่มี title");
  else {
    if (/[\r\n]/.test(signals.title)) problems.push("title มีตัวขึ้นบรรทัด");
    if (signals.title.length > TITLE_MAX_LENGTH) problems.push(`title ยาว ${signals.title.length} ตัวอักษร (เกิน ${TITLE_MAX_LENGTH})`);
    if (change.expect.titleIncludes && !signals.title.includes(change.expect.titleIncludes))
      problems.push(`title ไม่มี "${change.expect.titleIncludes}" แล้ว`);
  }
  if (!signals.description) problems.push("ไม่มี meta description");
  if (!signals.canonical) problems.push("ไม่มี canonical");
  else if (!signals.canonical.endsWith(change.path)) problems.push(`canonical ชี้ไป ${signals.canonical}`);
  if (change.expect.h1Includes && !signals.h1?.includes(change.expect.h1Includes))
    problems.push(`H1 ไม่มี "${change.expect.h1Includes}" แล้ว`);
  for (const type of change.expect.jsonLdTypes ?? []) {
    if (!signals.jsonLdTypes.includes(type)) problems.push(`JSON-LD ${type} หาย`);
  }
  if (signals.jsonLdTypes.includes("(invalid-json)")) problems.push("JSON-LD อ่านไม่ได้ (JSON เสีย)");
  return problems;
};
