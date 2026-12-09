"use client";

import React from "react";
import { ExternalLink, Info, Loader2, RefreshCw, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useSearchOpportunityOverview, useSyncSiteSearchNow } from "../tanstack/search-opportunity.query";
import type { DataState, OpportunityLane, WatchState, WeeklySearchTotal } from "../type/search-opportunity.type";

const number = (value: number) => value.toLocaleString("th-TH");

const formatDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });

const REPORT_STATE: Record<DataState, string> = {
  ok: "เทียบ 14 วันล่าสุดกับ 14 วันก่อนหน้า — แสดงเฉพาะหน้าที่คนเห็นเพิ่มขึ้น",
  no_baseline: "ยังไม่มีข้อมูลช่วงก่อนหน้าครบ 14 วัน — แสดงหน้าที่อันดับเข้าเกณฑ์ แต่ยังบอกไม่ได้ว่าเพิ่มขึ้นหรือไม่",
  waiting_for_data: "ข้อมูลช่วงล่าสุดยังไม่ครบ 14 วัน — รายการนี้เป็นตัวเลือกเบื้องต้น ยังไม่ใช่ข้อสรุป",
};

const LANE_LABEL: Record<OpportunityLane, string> = { category: "หน้าหมวด/บทความ", product: "หน้าสินค้า" };

const WATCH_LABEL: Record<WatchState, { label: string; className: string }> = {
  not_published: { label: "รอ deploy", className: "bg-muted text-muted-foreground hover:bg-muted" },
  waiting_for_data: { label: "รอข้อมูล Google", className: "bg-sky-100 text-sky-800 hover:bg-sky-100" },
  watching: { label: "กำลังติดตาม", className: "bg-sky-100 text-sky-800 hover:bg-sky-100" },
  no_baseline: { label: "ไม่มีข้อมูลก่อนแก้ให้เทียบ", className: "bg-amber-100 text-amber-800 hover:bg-amber-100" },
  ok: { label: "ไม่ตก", className: "bg-green-100 text-green-800 hover:bg-green-100" },
  dropped: { label: "ยอดตก — พิจารณา rollback", className: "bg-red-100 text-red-800 hover:bg-red-100" },
  broken: { label: "หน้า live มีปัญหา", className: "bg-red-100 text-red-800 hover:bg-red-100" },
};

const positionClass = (position: number) =>
  position <= 10 ? "text-green-600" : position <= 30 ? "text-amber-600" : "text-gray-500";

const WeeklyTable = ({ weeks }: { weeks: WeeklySearchTotal[] }) => {
  if (!weeks.length) return <p className="text-xs text-muted-foreground">ยังไม่มีข้อมูล — รอ cron รอบแรก หรือกดปุ่มดึงข้อมูลตอนนี้</p>;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>สัปดาห์</TableHead>
            <TableHead className="text-right">คลิก / เห็น (ทั้งเว็บ)</TableHead>
            <TableHead className="text-right">ไม่ใช่ชื่อเว็บเรา</TableHead>
            <TableHead className="text-right">คำทั่วไป (ไม่มี LG Subscribe)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...weeks].reverse().map((week) => (
            <TableRow key={week.weekStart}>
              <TableCell>
                {formatDay(week.weekStart)}
                {week.daysCovered < 7 && (
                  <span className="ml-2 text-xs text-amber-700">ข้อมูล {week.daysCovered}/7 วัน</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {number(week.clicks)} / {number(week.impressions)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {number(week.nonBrandClicks)} / {number(week.nonBrandImpressions)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {number(week.genericClicks)} / {number(week.genericImpressions)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

/**
 * @description Section "โอกาสจาก Google" — วงจร หา → แก้ → ติดตามผล ของทั้งเว็บ
 * @page /backoffice/seo/?section=opportunities
 * @access seo.manage
 * @features
 * - ยอด Google รายสัปดาห์ แยกคำค้นชื่อเว็บเรา / คำว่า LG Subscribe / คำทั่วไป · สัปดาห์ที่ข้อมูลไม่ครบบอกจำนวนวัน (ไม่โชว์เป็นยอดตก)
 * - หน้าอันดับเฉลี่ย 4–15 ที่คนเห็นเพิ่มขึ้น (ไม่นับคำค้นชื่อเว็บเรา) พร้อมคำค้นหลัก
 * - ติดตามผลการแก้ 14 วันจาก lib/seo/page-changes.ts: ก่อน/หลัง + ผลเช็คหน้า live ล่าสุด
 */
export const SeoSearchOpportunitySection = () => {
  const { data, isLoading, error } = useSearchOpportunityOverview();
  const sync = useSyncSiteSearchNow();

  if (isLoading) {
    return (
      <Card className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> กำลังโหลด…
      </Card>
    );
  }
  if (error || !data) {
    return <Card className="p-6 text-sm text-red-600">{error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ"}</Card>;
  }

  const { report } = data;

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-4 p-3 md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <TrendingUp className="h-4 w-4 text-primary" />
              ยอดจาก Google รายสัปดาห์
            </h2>
            <p className="text-xs text-muted-foreground">
              ข้อมูลถึงวันที่ {data.lastSyncedDate ? formatDay(data.lastSyncedDate) : "-"} (Google ปล่อยข้อมูลช้า ~3 วัน) · ยอดแยกกลุ่มคำนับเฉพาะคำค้นที่ Google เปิดเผย จึงน้อยกว่ายอดรวม
            </p>
          </div>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            ดึงข้อมูลตอนนี้
          </Button>
        </div>
        {!data.configured && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              ยังไม่ได้เชื่อม Google Search Console — ตั้งค่า <code>GSC_CLIENT_EMAIL</code>, <code>GSC_PRIVATE_KEY</code>,{" "}
              <code>GSC_SITE_URL</code> ก่อน ตัวเลขในหน้านี้ถึงจะเริ่มเก็บ
            </p>
          </div>
        )}
        <WeeklyTable weeks={data.weekly} />
      </Card>

      <Card className="flex flex-col gap-3 p-3 md:p-4">
        <div>
          <h2 className="text-base font-bold">หน้าที่อันดับ 4–15 และคนเห็นเพิ่มขึ้น</h2>
          <p className="text-xs text-muted-foreground">
            แก้ title/คำอธิบาย/หัวข้อให้ตรงคำค้นเล็กน้อยก็ขยับขึ้นหน้าแรกได้เร็วสุด · ไม่นับคำค้นชื่อเว็บเรา
            {report.recent && ` · ช่วง ${formatDay(report.recent.start)}–${formatDay(report.recent.end)} (มีข้อมูล ${report.recent.daysCovered}/14 วัน)`}
          </p>
          <p className={cn("mt-1 text-xs", report.state === "ok" ? "text-muted-foreground" : "text-amber-700")}>
            {REPORT_STATE[report.state]}
          </p>
        </div>
        {report.opportunities.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>หน้า</TableHead>
                  <TableHead>อันดับเฉลี่ย</TableHead>
                  <TableHead className="text-right">เห็น (ก่อนหน้า) / คลิก</TableHead>
                  <TableHead>คำค้นหลัก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.opportunities.map((item) => (
                  <TableRow key={item.page}>
                    <TableCell className="align-top">
                      <a href={item.path} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold hover:underline">
                        {item.path}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="text-xs text-muted-foreground">{LANE_LABEL[item.lane]}</p>
                    </TableCell>
                    <TableCell className={cn("align-top text-base font-semibold tabular-nums", positionClass(item.position))}>
                      {item.position.toFixed(1)}
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">
                      {number(item.impressions)}
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        ({item.previousImpressions == null ? "ยังไม่มีข้อมูล" : number(item.previousImpressions)})
                      </span>{" "}
                      / {number(item.clicks)}
                    </TableCell>
                    <TableCell className="align-top">
                      <ul className="flex flex-col gap-0.5 text-xs">
                        {item.topQueries.map((query) => (
                          <li key={query.query} className="flex gap-2">
                            <span className="truncate">{query.query}</span>
                            <span className={cn("shrink-0 tabular-nums", positionClass(query.position))}>
                              #{query.position.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">ยังไม่มีหน้าที่เข้าเกณฑ์</p>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-3 md:p-4">
        <div>
          <h2 className="text-base font-bold">ติดตามผลหลังแก้ 14 วัน</h2>
          <p className="text-xs text-muted-foreground">
            รายการมาจาก <code>lib/seo/page-changes.ts</code> (เพิ่มพร้อม commit ที่แก้หน้า) · เทียบคลิก/คนเห็น 14 วันก่อนกับหลัง deploy และเช็คหน้า live ทุกวันว่ายังตอบ 200 และ title/meta/canonical/JSON-LD ครบ
          </p>
        </div>
        {data.watch.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>หน้า / สิ่งที่แก้</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="text-right">ก่อนแก้ คลิก/เห็น</TableHead>
                  <TableHead className="text-right">หลังแก้ คลิก/เห็น</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.watch.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-md align-top">
                      <a href={row.path} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold hover:underline">
                        {row.path}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="text-xs text-muted-foreground">deploy {formatDay(row.publishedOn)} · {row.summary}</p>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge className={WATCH_LABEL[row.state].className}>{WATCH_LABEL[row.state].label}</Badge>
                      {row.lastCheck?.problems.map((problem) => (
                        <p key={problem} className="mt-1 text-xs text-red-700">
                          {problem}
                        </p>
                      ))}
                      {row.lastCheck && !row.lastCheck.problems.length && (
                        <p className="mt-1 text-xs text-muted-foreground">หน้า live ครบ (เช็ค {new Date(row.lastCheck.checkedAt).toLocaleDateString("th-TH")})</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">
                      {row.before.daysCovered ? `${number(row.before.clicks)} / ${number(row.before.impressions)}` : "ยังไม่มีข้อมูล"}
                      <p className="text-xs text-muted-foreground">{row.before.daysCovered}/14 วัน</p>
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">
                      {row.after.daysCovered ? `${number(row.after.clicks)} / ${number(row.after.impressions)}` : "ยังไม่มีข้อมูล"}
                      <p className="text-xs text-muted-foreground">{row.after.daysCovered}/14 วัน</p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">ยังไม่มีการแก้ที่ต้องติดตาม</p>
        )}
      </Card>
    </div>
  );
};
