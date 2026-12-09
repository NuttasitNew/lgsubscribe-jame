import type { SeoChangeKind } from "@/lib/seo/page-changes";

export type DataState = "ok" | "waiting_for_data" | "no_baseline";

export type SearchQueryRow = {
  date: Date;
  page: string;
  query: string;
  clicks: number;
  impressions: number;
  position: number;
};

export type SearchPageRow = { date: Date; page: string; clicks: number; impressions: number };

export type SyncDayRow = { date: Date; clicks: number; impressions: number };

export type WeeklySearchTotal = {
  /** วันจันทร์ของสัปดาห์ yyyy-MM-dd */
  weekStart: string;
  /** จำนวนวันในสัปดาห์ที่ข้อมูล Google ครบแล้ว (0–7) */
  daysCovered: number;
  /** ยอดรวมทั้งเว็บ รวมคำค้นที่ Google ซ่อน */
  clicks: number;
  impressions: number;
  /** เฉพาะคำค้นที่ไม่ใช่ชื่อเว็บเรา (generic + program) จากแถวที่ Google เปิดเผยคำค้น */
  nonBrandClicks: number;
  nonBrandImpressions: number;
  /** เฉพาะคำทั่วไป ไม่มีคำว่า LG Subscribe */
  genericClicks: number;
  genericImpressions: number;
};

/** หน้าหมวด/บทความ/คู่มือ (เทียบคู่แข่งได้) กับหน้าสินค้ารายรุ่น — วัดผลแยกเลนกัน */
export type OpportunityLane = "category" | "product";

export type SearchOpportunity = {
  page: string;
  path: string;
  lane: OpportunityLane;
  /** อันดับเฉลี่ยถ่วง impressions ของคำค้นที่ไม่ใช่แบรนด์ ช่วงล่าสุด */
  position: number;
  impressions: number;
  clicks: number;
  /** ช่วงก่อนหน้า — null = ยังไม่มีข้อมูลช่วงฐาน */
  previousImpressions: number | null;
  topQueries: { query: string; impressions: number; position: number }[];
};

export type OpportunityReport = {
  state: DataState;
  recent: { start: string; end: string; daysCovered: number } | null;
  previous: { start: string; end: string; daysCovered: number } | null;
  opportunities: SearchOpportunity[];
};

export type WatchState = "waiting_for_data" | "watching" | "no_baseline" | "ok" | "dropped" | "broken" | "not_published";

export type WatchMetrics = { clicks: number; impressions: number; daysCovered: number };

export type WatchRow = {
  id: string;
  path: string;
  publishedOn: string;
  kinds: SeoChangeKind[];
  summary: string;
  state: WatchState;
  before: WatchMetrics;
  after: WatchMetrics;
  lastCheck: { checkedAt: string; httpStatus: number; problems: string[] } | null;
};

export type SearchOpportunityOverview = {
  configured: boolean;
  lastSyncedDate: string | null;
  weekly: WeeklySearchTotal[];
  report: OpportunityReport;
  watch: WatchRow[];
};
