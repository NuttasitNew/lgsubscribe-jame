import { WATCH_DAYS, type SeoPageChange } from "@/lib/seo/page-changes";
import { classifySearchTerm } from "@/lib/seo/search-terms";
import type {
  OpportunityReport,
  SearchOpportunity,
  SearchPageRow,
  SearchQueryRow,
  SyncDayRow,
  WatchMetrics,
  WatchRow,
  WeeklySearchTotal,
} from "../type/search-opportunity.type";

const DAY = 86400000;
/** หน้าที่อันดับเฉลี่ยอยู่ช่วงนี้ = อยู่หน้า 1 ล่าง ถึงต้นหน้า 2 แก้เล็กน้อยแล้วได้คลิกเร็วสุด */
export const OPPORTUNITY_POSITION = { min: 4, max: 15 } as const;
const WINDOW_DAYS = 14;
/** ยอดหลังแก้ต่ำกว่าก่อนแก้เกินสัดส่วนนี้ = เตือนให้พิจารณา rollback */
const DROP_RATIO = 0.7;
const DROP_MIN_IMPRESSIONS = 20;
const DROP_MIN_CLICKS = 5;

export const toDateKey = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => toDateKey(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY));
const inRange = (day: string, start: string, end: string) => day >= start && day <= end;
const pathOf = (page: string) => {
  try {
    return new URL(page).pathname;
  } catch {
    return page;
  }
};
const countCovered = (synced: Set<string>, start: string, end: string) => {
  let count = 0;
  for (let day = start; day <= end; day = addDays(day, 1)) if (synced.has(day)) count++;
  return count;
};
const mondayOf = (day: string) => {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
};

/**
 * @description ยอด Google รายสัปดาห์ (จันทร์–อาทิตย์): ทั้งเว็บ, ไม่ใช่ชื่อเว็บเรา, และคำทั่วไปล้วน
 * @logic ยอดรวมมาจาก SeoSiteSyncDay (รวมคำค้นที่ Google ซ่อน) · ยอดแยกกลุ่มคำมาจากแถว query ที่ Google เปิดเผยเท่านั้น จึงอาจน้อยกว่ายอดรวม
 *        สัปดาห์ที่ daysCovered < 7 ต้องแสดงว่าข้อมูลยังไม่ครบ ห้ามอ่านเป็นยอดตก
 */
export const buildWeeklySearchTotals = (syncDays: SyncDayRow[], queryRows: SearchQueryRow[]): WeeklySearchTotal[] => {
  const weeks = new Map<string, WeeklySearchTotal>();
  const week = (day: string) => {
    const key = mondayOf(day);
    let total = weeks.get(key);
    if (!total) {
      total = {
        weekStart: key,
        daysCovered: 0,
        clicks: 0,
        impressions: 0,
        nonBrandClicks: 0,
        nonBrandImpressions: 0,
        genericClicks: 0,
        genericImpressions: 0,
      };
      weeks.set(key, total);
    }
    return total;
  };
  const synced = new Set<string>();
  for (const row of syncDays) {
    const day = toDateKey(row.date);
    synced.add(day);
    const total = week(day);
    total.daysCovered++;
    total.clicks += row.clicks;
    total.impressions += row.impressions;
  }
  for (const row of queryRows) {
    const day = toDateKey(row.date);
    if (!synced.has(day)) continue;
    const group = classifySearchTerm(row.query);
    if (group === "brand") continue;
    const total = week(day);
    total.nonBrandClicks += row.clicks;
    total.nonBrandImpressions += row.impressions;
    if (group === "generic") {
      total.genericClicks += row.clicks;
      total.genericImpressions += row.impressions;
    }
  }
  return [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
};

/**
 * @description หาหน้าที่อันดับเฉลี่ย 4–15 (คิดเฉพาะคำค้นที่ไม่ใช่ชื่อเว็บเรา) และ impressions เพิ่มขึ้นเทียบ 14 วันก่อนหน้า
 * @logic
 * - ช่วงล่าสุด = 14 วันที่จบที่วันล่าสุดที่ sync ครบ · ช่วงฐาน = 14 วันก่อนหน้านั้น
 * - ช่วงล่าสุดไม่ครบ 14 วัน → waiting_for_data: แสดงหน้าที่อันดับเข้าเกณฑ์ไว้ก่อน แต่ยังไม่ตัดสินว่า "เพิ่มขึ้น"
 * - ช่วงฐานไม่ครบ → no_baseline: previousImpressions = null ไม่ใช่ 0
 * - ครบทั้งคู่ → ok: เก็บเฉพาะหน้าที่ impressions ช่วงล่าสุดมากกว่าช่วงฐาน เรียงตามที่เพิ่มขึ้นมากสุด
 */
export const findSearchOpportunities = (syncedDays: string[], queryRows: SearchQueryRow[]): OpportunityReport => {
  const synced = new Set(syncedDays);
  const lastDay = [...synced].sort().at(-1);
  if (!lastDay) return { state: "waiting_for_data", recent: null, previous: null, opportunities: [] };

  const recent = { start: addDays(lastDay, -(WINDOW_DAYS - 1)), end: lastDay, daysCovered: 0 };
  const previous = { start: addDays(lastDay, -(WINDOW_DAYS * 2 - 1)), end: addDays(lastDay, -WINDOW_DAYS), daysCovered: 0 };
  recent.daysCovered = countCovered(synced, recent.start, recent.end);
  previous.daysCovered = countCovered(synced, previous.start, previous.end);
  const state = recent.daysCovered < WINDOW_DAYS ? "waiting_for_data" : previous.daysCovered < WINDOW_DAYS ? "no_baseline" : "ok";

  const pages = new Map<
    string,
    { impressions: number; clicks: number; weighted: number; previous: number; queries: Map<string, { impressions: number; weighted: number }> }
  >();
  for (const row of queryRows) {
    const day = toDateKey(row.date);
    if (!synced.has(day) || classifySearchTerm(row.query) === "brand") continue;
    const isRecent = inRange(day, recent.start, recent.end);
    if (!isRecent && !inRange(day, previous.start, previous.end)) continue;
    let page = pages.get(row.page);
    if (!page) {
      page = { impressions: 0, clicks: 0, weighted: 0, previous: 0, queries: new Map() };
      pages.set(row.page, page);
    }
    if (!isRecent) {
      page.previous += row.impressions;
      continue;
    }
    page.impressions += row.impressions;
    page.clicks += row.clicks;
    page.weighted += row.position * row.impressions;
    const query = page.queries.get(row.query) ?? { impressions: 0, weighted: 0 };
    query.impressions += row.impressions;
    query.weighted += row.position * row.impressions;
    page.queries.set(row.query, query);
  }

  const opportunities: SearchOpportunity[] = [];
  for (const [page, value] of pages) {
    if (!value.impressions) continue;
    const position = value.weighted / value.impressions;
    if (position < OPPORTUNITY_POSITION.min || position > OPPORTUNITY_POSITION.max) continue;
    const previousImpressions = state === "ok" ? value.previous : null;
    if (state === "ok" && value.impressions <= value.previous) continue;
    const path = pathOf(page);
    opportunities.push({
      page,
      path,
      lane: /^\/products\/[^/]+\/$/.test(path) ? "product" : "category",
      position,
      impressions: value.impressions,
      clicks: value.clicks,
      previousImpressions,
      topQueries: [...value.queries]
        .map(([query, item]) => ({ query, impressions: item.impressions, position: item.weighted / item.impressions }))
        .sort((a, b) => b.impressions - a.impressions)
        .slice(0, 5),
    });
  }
  opportunities.sort(
    (a, b) => b.impressions - (b.previousImpressions ?? 0) - (a.impressions - (a.previousImpressions ?? 0)) || a.position - b.position,
  );
  return { state, recent, previous, opportunities };
};

/**
 * @description สถานะการติดตามผลการแก้ SEO รายหน้า: เทียบคลิก/impressions 14 วันก่อนแก้กับ 14 วันหลังแก้ + ผลเช็คหน้า live ล่าสุด
 * @logic
 * - ก่อนแก้ = publishedOn−14 ถึง publishedOn−1 · หลังแก้ = publishedOn+1 ถึง publishedOn+14 (วัน deploy มีทั้งก่อน/หลัง จึงไม่นับ)
 * - เช็คหน้า live ล่าสุดมีปัญหา → broken ก่อนเสมอ
 * - หลังแก้ยังไม่ครบ 14 วัน → waiting_for_data (ยังไม่มีสักวัน) / watching (กำลังเก็บ) · ก่อนแก้ไม่ครบ → no_baseline
 * - ครบทั้งคู่ และยอดหลังแก้ต่ำกว่าก่อนแก้เกิน 30% (ฐานต้องมีอย่างน้อย 20 impressions หรือ 5 คลิก) → dropped = เตือนให้พิจารณา rollback
 */
export const evaluateWatchChanges = (
  changes: SeoPageChange[],
  syncedDays: string[],
  pageRows: SearchPageRow[],
  latestChecks: Map<string, { checkedAt: Date; httpStatus: number; problems: string[] }>,
  today: string,
): WatchRow[] => {
  const synced = new Set(syncedDays);
  const metrics = (path: string, start: string, end: string): WatchMetrics => {
    const result = { clicks: 0, impressions: 0, daysCovered: countCovered(synced, start, end) };
    for (const row of pageRows) {
      const day = toDateKey(row.date);
      if (pathOf(row.page) !== path || !synced.has(day) || !inRange(day, start, end)) continue;
      result.clicks += row.clicks;
      result.impressions += row.impressions;
    }
    return result;
  };

  return changes
    .map((change) => {
      const before = metrics(change.path, addDays(change.publishedOn, -WATCH_DAYS), addDays(change.publishedOn, -1));
      const after = metrics(change.path, addDays(change.publishedOn, 1), addDays(change.publishedOn, WATCH_DAYS));
      const check = latestChecks.get(change.path);
      const lastCheck = check
        ? { checkedAt: check.checkedAt.toISOString(), httpStatus: check.httpStatus, problems: check.problems }
        : null;
      const dropped =
        (before.impressions >= DROP_MIN_IMPRESSIONS && after.impressions < before.impressions * DROP_RATIO) ||
        (before.clicks >= DROP_MIN_CLICKS && after.clicks < before.clicks * DROP_RATIO);
      const state: WatchRow["state"] =
        today < change.publishedOn
          ? "not_published"
          : lastCheck?.problems.length
            ? "broken"
            : after.daysCovered === 0
              ? "waiting_for_data"
              : after.daysCovered < WATCH_DAYS
                ? "watching"
                : before.daysCovered < WATCH_DAYS
                  ? "no_baseline"
                  : dropped
                    ? "dropped"
                    : "ok";
      return {
        id: change.id,
        path: change.path,
        publishedOn: change.publishedOn,
        kinds: change.kinds,
        summary: change.summary,
        state,
        before,
        after,
        lastCheck,
      };
    })
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
};
