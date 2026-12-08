"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Info, Loader2, RefreshCw, SearchCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useProductSearchOverview, useSyncProductSearchNow } from "../tanstack/product-search.query";
import type { IndexCoveragePoint, ProductIndexState, ProductSearchRow } from "../type/product-search.type";

const INDEX_LABEL: Record<ProductIndexState, { label: string; className: string }> = {
  indexed: { label: "อยู่บน Google แล้ว", className: "bg-green-100 text-green-800 hover:bg-green-100" },
  not_indexed: { label: "ยังไม่อยู่บน Google", className: "bg-red-100 text-red-800 hover:bg-red-100" },
  error: { label: "ตรวจไม่สำเร็จ", className: "bg-amber-100 text-amber-800 hover:bg-amber-100" },
  unchecked: { label: "ยังไม่ได้ตรวจ", className: "bg-muted text-muted-foreground hover:bg-muted" },
};

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" }) : "-";

const positionClass = (position: number) =>
  position <= 10 ? "text-green-600" : position <= 30 ? "text-amber-600" : "text-gray-500";

/** กราฟแท่งจำนวนหน้าสินค้าที่ index ต่อวัน — เห็นว่าแก้แล้วติดเพิ่มขึ้นไหม */
const CoverageBars = ({ points }: { points: IndexCoveragePoint[] }) => {
  if (points.length < 2) return <p className="text-xs text-muted-foreground">ต้องมีข้อมูลอย่างน้อย 2 วันถึงจะเห็นแนวโน้ม</p>;
  const max = Math.max(1, ...points.map((point) => point.productUrls));
  return (
    <div className="flex h-16 items-end gap-0.5" aria-label="จำนวนหน้าสินค้าที่อยู่บน Google รายวัน">
      {points.map((point) => (
        <div
          key={point.date}
          title={`${point.date}: ${point.productIndexed}/${point.productUrls} หน้า`}
          className="min-w-1 flex-1 rounded-t bg-primary/70"
          style={{ height: `${Math.max(4, (point.productIndexed / max) * 100)}%` }}
        />
      ))}
    </div>
  );
};

const ModelRankCell = ({ row }: { row: ProductSearchRow }) => {
  if (row.modelPosition == null) return <span className="text-xs text-muted-foreground">ยังไม่ติดผลค้นหา</span>;
  const delta = row.modelPositionPrevious != null ? row.modelPositionPrevious - row.modelPosition : null;
  return (
    <div className="flex items-center gap-1.5">
      <span className={cn("text-base font-semibold tabular-nums", positionClass(row.modelPosition))}>
        {row.modelPosition.toFixed(1)}
      </span>
      {delta != null && Math.abs(delta) >= 0.5 ? (
        <span className={cn("flex items-center text-xs", delta > 0 ? "text-green-600" : "text-red-600")}>
          {delta > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
          {Math.abs(delta).toFixed(1)}
        </span>
      ) : null}
    </div>
  );
};

/**
 * @description Section "หน้าสินค้าบน Google" — วัดผล SEO หน้ารายรุ่น
 * @page /backoffice/seo/?section=products
 * @access seo.manage
 * @features
 * - ตัวเลขสรุป: หน้าสินค้าที่ index แล้ว / ทั้งหมด, หน้าที่มีคนเห็นจากคำค้นชื่อรุ่น, คลิก 28 วัน + กราฟรายวัน
 * - ตารางรายรุ่น: สถานะ index (เหตุผลจาก Google), อันดับคำค้นชื่อรุ่นเทียบ 7 วันก่อน, คำค้นที่พามา
 * - ปุ่ม "ตรวจตอนนี้": ตรวจ index + ดึงคำค้นทันที (ปกติ cron ทำทุกวัน 02:45 น.)
 */
export const SeoProductSearchSection = () => {
  const { data, isLoading, error } = useProductSearchOverview();
  const sync = useSyncProductSearchNow();
  const [filter, setFilter] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);

  const rows = useMemo(() => {
    const term = filter.trim().toUpperCase();
    return (data?.rows ?? []).filter(
      (row) =>
        (!onlyMissing || row.indexState !== "indexed") &&
        (!term || row.model.toUpperCase().includes(term) || row.name.toUpperCase().includes(term)),
    );
  }, [data?.rows, filter, onlyMissing]);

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

  const productTotal = data.rows.length;
  const indexed = data.rows.filter((row) => row.indexState === "indexed").length;
  const withModelImpressions = data.rows.filter((row) => row.modelPosition != null).length;
  const clicks = data.rows.reduce((sum, row) => sum + row.clicks, 0);
  const checked = data.rows.some((row) => row.indexState !== "unchecked");

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-4 p-3 md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <SearchCheck className="h-4 w-4 text-primary" />
              หน้าสินค้าบน Google
            </h2>
            <p className="text-xs text-muted-foreground">
              ตรวจล่าสุด {formatDate(data.lastInspectedAt)} · คำค้นถึงวันที่ {data.lastQueryDate ?? "-"} (Google ปล่อยข้อมูลช้า ~3 วัน)
            </p>
          </div>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            ตรวจตอนนี้
          </Button>
        </div>

        {!data.configured && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              ยังไม่ได้เชื่อม Google Search Console — ตั้งค่า <code>GSC_CLIENT_EMAIL</code>, <code>GSC_PRIVATE_KEY</code>,{" "}
              <code>GSC_SITE_URL</code> บน Vercel และเพิ่มอีเมล service account เป็นผู้ใช้ใน Search Console ก่อน ตัวเลขในหน้านี้ถึงจะเริ่มเก็บ
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">หน้าสินค้าที่อยู่บน Google</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {checked ? indexed : "-"}
              <span className="text-sm font-medium text-muted-foreground"> / {productTotal}</span>
            </p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">รุ่นที่ติดผลค้นหาด้วยชื่อรุ่น (7 วัน)</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {withModelImpressions}
              <span className="text-sm font-medium text-muted-foreground"> / {productTotal}</span>
            </p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">คลิกเข้าหน้าสินค้าจาก Google (30 วัน)</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{clicks.toLocaleString("th-TH")}</p>
          </div>
        </div>

        <div>
          <p className="mb-1 text-xs text-muted-foreground">จำนวนหน้าสินค้าที่อยู่บน Google รายวัน</p>
          <CoverageBars points={data.coverage} />
        </div>
      </Card>

      <Card className="flex flex-col gap-3 p-3 md:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="ค้นหารุ่น เช่น FX1414S2KA"
            className="h-9 max-w-xs"
          />
          <Button size="sm" variant={onlyMissing ? "default" : "outline"} onClick={() => setOnlyMissing((value) => !value)}>
            เฉพาะที่ยังไม่อยู่บน Google
          </Button>
          <span className="text-xs text-muted-foreground">{rows.length} รุ่น</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>รุ่น</TableHead>
                <TableHead>สถานะบน Google</TableHead>
                <TableHead>อันดับคำค้นชื่อรุ่น</TableHead>
                <TableHead className="text-right">เห็น / คลิก</TableHead>
                <TableHead>คำค้นที่พามา</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.slug}>
                  <TableCell className="align-top">
                    <a
                      href={row.path}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 font-semibold hover:underline"
                    >
                      {row.model}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="text-xs text-muted-foreground">{row.category}</p>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge className={INDEX_LABEL[row.indexState].className}>{INDEX_LABEL[row.indexState].label}</Badge>
                    {row.coverageState && <p className="mt-1 text-xs text-muted-foreground">{row.coverageState}</p>}
                    {row.error && <p className="mt-1 max-w-56 truncate text-xs text-amber-700" title={row.error}>{row.error}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      Google เข้าล่าสุด {formatDate(row.lastCrawlTime)}
                      {row.firstIndexedAt ? ` · ติดครั้งแรก ${formatDate(row.firstIndexedAt)}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="align-top">
                    <ModelRankCell row={row} />
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {row.impressions.toLocaleString("th-TH")} / {row.clicks.toLocaleString("th-TH")}
                  </TableCell>
                  <TableCell className="align-top">
                    {row.topQueries.length ? (
                      <ul className="flex flex-col gap-0.5 text-xs">
                        {row.topQueries.map((query) => (
                          <li key={query.query} className="flex gap-2">
                            <span className={cn("truncate", query.isModelQuery && "font-semibold")}>{query.query}</span>
                            <span className={cn("shrink-0 tabular-nums", positionClass(query.position))}>
                              #{query.position.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
