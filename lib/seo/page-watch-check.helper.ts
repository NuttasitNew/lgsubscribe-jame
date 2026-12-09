import "server-only";
import prisma from "@/lib/seo/prisma";
import { siteConfig } from "@/lib/site";
import { seoPageChanges, WATCH_DAYS, type SeoPageChange } from "./page-changes";
import { findPageSeoProblems, parsePageSeoSignals } from "./page-seo-signals";

const DAY = 86400000;

/** @description การแก้ที่ยังอยู่ในช่วงติดตาม (deploy แล้ว และยังไม่เกิน {@link WATCH_DAYS} วัน + 1 วันเผื่อข้อมูลช้า) */
export const activeWatchChanges = (today: string, changes: SeoPageChange[] = seoPageChanges) =>
  changes.filter((change) => {
    const elapsed = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${change.publishedOn}T00:00:00Z`)) / DAY;
    return elapsed >= 0 && elapsed <= WATCH_DAYS + 1;
  });

/**
 * @description เปิดหน้า live ของการแก้ที่อยู่ในช่วงติดตาม แล้วบันทึกว่าตอบ 200 และ title/meta/canonical/JSON-LD ยังอยู่ครบ
 * @logic หน้าเดียวกันหลายการแก้ → fetch ครั้งเดียว รวมปัญหาของทุกการแก้ · fetch พังบันทึกเป็น status 0
 * @usedBy app/api/cron/seo-index-sync/route.ts
 */
export const runPageWatchChecks = async (today: string) => {
  const byPath = new Map<string, SeoPageChange[]>();
  for (const change of activeWatchChanges(today)) byPath.set(change.path, [...(byPath.get(change.path) ?? []), change]);

  const results: { path: string; httpStatus: number; problems: string[] }[] = [];
  for (const [path, changes] of byPath) {
    let httpStatus = 0;
    let html = "";
    try {
      const response = await fetch(`${siteConfig.url}${path}`, { redirect: "manual", cache: "no-store" });
      httpStatus = response.status;
      html = response.ok ? await response.text() : "";
    } catch {
      httpStatus = 0;
    }
    const signals = parsePageSeoSignals(html);
    const problems = [...new Set(changes.flatMap((change) => findPageSeoProblems(httpStatus, signals, change)))];
    await prisma.seoPageWatchCheck.create({
      data: {
        path,
        httpStatus,
        title: signals.title,
        description: signals.description,
        canonical: signals.canonical,
        jsonLdTypes: signals.jsonLdTypes,
        problems,
      },
    });
    results.push({ path, httpStatus, problems });
  }
  return results;
};
