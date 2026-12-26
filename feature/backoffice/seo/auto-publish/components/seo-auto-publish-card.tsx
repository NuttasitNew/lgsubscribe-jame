"use client";

import React, { useState } from "react";
import { CalendarClock, ChevronDown, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSeoArticleNavigation } from "../../seo-article/nuqs/seo-article-navigation-param";
import { AUTO_PUBLISH_MAX_PER_DAY } from "../constant/auto-publish.constant";
import { useAutoPublishOverview } from "../tanstack/get-auto-publish-overview.query";
import { useSaveAutoPublishSetting } from "../tanstack/save-auto-publish-setting.mutation";
import type {
  AutoPublishOverview,
  AutoPublishQueueItem,
  AutoPublishSettingValues,
} from "../type/auto-publish.type";

const PREVIEW_COUNT = 5;

const formatThaiDateTime = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));

/**
 * @description การ์ดตั้งค่า "ทยอยเผยแพร่อัตโนมัติ" บนหัว section รอรีวิว — เปิด/ปิด, วันละกี่เรื่อง, หยุดเขียนร่างรายวัน
 *              พร้อมคิวถัดไป, เรื่องที่ระบบข้าม (ต้องมีคนแก้) และประวัติการตั้งค่า
 * @page /backoffice/seo/?section=draft
 * @parent {@link ../../seo-article/components/seo-article-hub-main.tsx}
 * @access super-admin
 * @why กดชื่อบทความในคิวเปิด dialog รีวิวเดียวกับการ์ดในรายการ — ตรวจ/ปัดตกก่อนถึงคิวได้ทันที
 */
export const SeoAutoPublishCard = () => {
  const { data, isLoading, error } = useAutoPublishOverview();

  if (isLoading || !data) {
    return (
      <Card className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        {error ? (
          `โหลดการทยอยเผยแพร่ไม่สำเร็จ: ${error.message}`
        ) : (
          <Loader2 className="size-4 animate-spin" />
        )}
      </Card>
    );
  }
  return <AutoPublishPanel key={data.setting.revision} data={data} />;
};

/** @why key = revision → บันทึกแล้วฟอร์มเริ่มจากค่าใหม่ โดยไม่ต้อง sync state ใน effect */
const AutoPublishPanel = ({ data }: { data: AutoPublishOverview }) => {
  const save = useSaveAutoPublishSetting();
  const [form, setForm] = useState<AutoPublishSettingValues>(() => ({
    autoPublishEnabled: data.setting.autoPublishEnabled,
    articlesPerDay: data.setting.articlesPerDay,
    dailyDraftEnabled: data.setting.dailyDraftEnabled,
  }));
  const [perDayText, setPerDayText] = useState(String(data.setting.articlesPerDay));

  const ready = data.queue.filter((item) => item.blockedReason == null);
  const blocked = data.queue.filter((item) => item.blockedReason != null);
  const perDay = Number(perDayText);
  const perDayValid = Number.isInteger(perDay) && perDay >= 1 && perDay <= AUTO_PUBLISH_MAX_PER_DAY;
  const dirty =
    form.autoPublishEnabled !== data.setting.autoPublishEnabled ||
    form.dailyDraftEnabled !== data.setting.dailyDraftEnabled ||
    perDay !== data.setting.articlesPerDay;
  const daysLeft =
    data.setting.articlesPerDay > 0 ? Math.ceil(ready.length / data.setting.articlesPerDay) : 0;

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-5 text-primary" />
          <h2 className="font-semibold">ทยอยเผยแพร่อัตโนมัติ</h2>
          <Badge
            className={
              data.setting.autoPublishEnabled ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"
            }
          >
            {data.setting.autoPublishEnabled ? "เปิดอยู่" : "ปิดอยู่"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">ระบบเผยแพร่ทุกวันเวลา 09:00 น.</p>
      </div>

      <p className="text-sm">
        วันนี้ระบบเผยแพร่ไปแล้ว {data.publishedToday}/{data.setting.articlesPerDay} เรื่อง · พร้อมขึ้นคิว{" "}
        {ready.length} เรื่อง
        {data.setting.autoPublishEnabled && ready.length > 0 && ` (หมดคิวในราว ${daysLeft} วัน)`}
        {blocked.length > 0 && ` · ต้องมีคนแก้ก่อน ${blocked.length} เรื่อง`}
      </p>

      <div className="flex flex-col gap-3 rounded-md border p-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id="auto-publish-enabled"
              checked={form.autoPublishEnabled}
              onCheckedChange={(checked) => setForm({ ...form, autoPublishEnabled: checked === true })}
            />
            <Label htmlFor="auto-publish-enabled">เผยแพร่ร่างให้อัตโนมัติ</Label>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="auto-publish-per-day">วันละ</Label>
            <Input
              id="auto-publish-per-day"
              type="number"
              inputMode="numeric"
              min={1}
              max={AUTO_PUBLISH_MAX_PER_DAY}
              value={perDayText}
              onChange={(event) => setPerDayText(event.target.value)}
              className="h-9 w-20"
              aria-invalid={!perDayValid}
            />
            <span className="text-sm">เรื่อง</span>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="daily-draft-enabled"
              checked={form.dailyDraftEnabled}
              onCheckedChange={(checked) => setForm({ ...form, dailyDraftEnabled: checked === true })}
            />
            <Label htmlFor="daily-draft-enabled">ให้ AI เขียนร่างใหม่ทุกวัน</Label>
          </div>
        </div>
        {!perDayValid && (
          <p className="text-xs text-red-600">ใส่จำนวน 1–{AUTO_PUBLISH_MAX_PER_DAY} เรื่องต่อวัน</p>
        )}
        <div>
          <Button
            size="sm"
            disabled={!dirty || !perDayValid || save.isPending}
            onClick={() => save.mutate({ ...form, articlesPerDay: perDay, revision: data.setting.revision })}
          >
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            บันทึกการตั้งค่า
          </Button>
        </div>
      </div>

      {data.lastRunAt && data.lastRunResult && (
        <p className="text-xs text-muted-foreground">
          รอบล่าสุด {formatThaiDateTime(data.lastRunAt)} — เผยแพร่ {data.lastRunResult.published.length}{" "}
          เรื่อง
          {data.lastRunResult.published.length > 0 &&
            `: ${data.lastRunResult.published.map((item) => item.title).join(" · ")}`}
        </p>
      )}

      <QueueList title={`คิวถัดไป (${ready.length})`} items={ready.slice(0, PREVIEW_COUNT)} defaultOpen />
      {blocked.length > 0 && <QueueList title={`ระบบข้าม รอคนแก้ (${blocked.length})`} items={blocked} />}

      <Collapsible>
        <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium">
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
          ประวัติการตั้งค่า
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
            {data.history.length === 0 && <li>ยังไม่เคยแก้</li>}
            {data.history.map((entry) => (
              <li key={entry.createdAt}>
                {formatThaiDateTime(entry.createdAt)} · {entry.changedBy} — เผยแพร่อัตโนมัติ{" "}
                {entry.autoPublishEnabled ? "เปิด" : "ปิด"} วันละ {entry.articlesPerDay} เรื่อง ·
                เขียนร่างรายวัน {entry.dailyDraftEnabled ? "เปิด" : "ปิด"}
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};

const QueueList = ({
  title,
  items,
  defaultOpen = false,
}: {
  title: string;
  items: AutoPublishQueueItem[];
  defaultOpen?: boolean;
}) => {
  const { openReview } = useSeoArticleNavigation();
  return (
    <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium">
        <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
        {title}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="mt-2 flex flex-col gap-1">
          {items.length === 0 && <li className="text-xs text-muted-foreground">ไม่มี</li>}
          {items.map((item) => (
            <li key={item.seoArticleId}>
              <button
                type="button"
                onClick={() => void openReview(item.seoArticleId)}
                className="w-full rounded px-2 py-1 text-left text-sm hover:bg-muted"
              >
                {item.title}
                {item.blockedReason && (
                  <span className="block text-xs text-amber-700">{item.blockedReason}</span>
                )}
              </button>
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
};
