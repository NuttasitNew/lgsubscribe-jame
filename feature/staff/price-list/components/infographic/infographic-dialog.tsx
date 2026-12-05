"use client";

import { useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  GripVertical,
  ImageIcon,
  ListPlus,
  Loader2,
  X,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { compareInfographicData, splitInfographicData, type InfographicData } from "./infographic-data";
import { productSpecs, specLabelFor, specOrder, type SpecLabel } from "./product-specs";
import { SHEET_PREFIX, sheetLabels } from "./spec-sheet";
import { PRICE_ROWS, defaultCompareRows, isPriceRow } from "./compare-rows";
import {
  infographicTemplates,
  templateWidth,
  type Device,
  type InfographicTemplate,
} from "./infographic-templates";

type Format = "pdf" | "png";
type Scope = "all" | "each";

/** Scale a template's real-size node down to `width` px; `height` clips (null = whole node). */
function Scaled({
  template,
  data,
  width,
  maxHeight,
  nodeRef,
  device,
}: {
  template: InfographicTemplate;
  data: InfographicData;
  device: Device;
  width: number;
  maxHeight?: number;
  nodeRef?: (el: HTMLDivElement | null) => void;
}) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [naturalHeight, setNaturalHeight] = useState(template.height ?? 1528);
  useLayoutEffect(() => {
    if (template.height || !el) return;
    const ro = new ResizeObserver(() => setNaturalHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [template.height, el, device]);
  const natural = templateWidth(template, device);
  const scale = width / natural;
  // Fixed-size templates use their own height (state may hold the quote sheet's from before a switch).
  const height = Math.min((template.height ?? naturalHeight) * scale, maxHeight ?? Infinity);
  const { Component } = template;
  return (
    <div style={{ width, height, overflow: "hidden", position: "relative" }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: natural }}>
        <div
          ref={(next) => {
            setEl(next);
            nodeRef?.(next);
          }}
          style={{ width: natural }}
        >
          <Component data={data} device={device} />
        </div>
      </div>
    </div>
  );
}

function fileName(template: InfographicTemplate, data: InfographicData, format: Format, split = false) {
  if (template.id === "compare" && !split)
    return `LG-Subscribe-compare-${data.products.length}-models-${data.today}.${format}`;
  const model = split
    ? `${data.products.length}-models`
    : data.products.length === 1
      ? data.products[0].model
      : `${data.units}-units`;
  const safe = model
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `LG-Subscribe-${template.id}-${safe}-${data.today}.${format}`;
}

const toCanvas = async (node: HTMLElement) =>
  (await import("html-to-image")).toCanvas(node, {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    cacheBust: false,
  });

/** One image as a PNG Blob (2× pixels so text stays sharp when zoomed or printed). */
async function renderPng(node: HTMLElement): Promise<Blob> {
  const canvas = await toCanvas(node);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/png"),
  );
}

/** Every image as one PDF, a page each, sized to the image (1080 px → 810 pt). */
async function renderPdf(nodes: HTMLElement[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const node of nodes) {
    const canvas = await toCanvas(node);
    const w = node.offsetWidth * 0.75;
    const h = node.offsetHeight * 0.75;
    const orientation = h >= w ? "portrait" : "landscape";
    if (!pdf) pdf = new jsPDF({ orientation, unit: "pt", format: [w, h] });
    else pdf.addPage([w, h], orientation);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
  }
  return pdf!.output("blob");
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One row in the table list: drag handle (dnd-kit sortable, animates the others aside) + untick to hide. */
function SortableRow({ id, label, onHide }: { id: string; label: string; onHide: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex min-h-9 items-center gap-1 rounded-lg bg-white pr-1.5 ring-1 ring-border",
        isDragging && "z-10 scale-[1.02] shadow-lg ring-2 ring-primary",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`ลากเพื่อย้าย ${label}`}
        className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <button
        type="button"
        role="checkbox"
        aria-checked
        onClick={onHide}
        className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-sm"
      >
        <CheckBox on />
        <span className="min-w-0 truncate">{label}</span>
      </button>
    </li>
  );
}

function CheckBox({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex size-[18px] shrink-0 items-center justify-center rounded border-2",
        on ? "border-primary bg-primary text-white" : "border-muted-foreground/40 bg-white",
      )}
    >
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
}

/**
 * Rows of the compare image: rows in the table (drag the handle to reorder, untick to hide)
 * and rows that can be added. Works with a mouse, touch and the keyboard (space + arrows).
 */
function SpecPicker({
  title,
  shown,
  hidden,
  label,
  onChange,
  onReset,
  customized,
}: {
  title: string;
  shown: string[];
  hidden: string[];
  label: (id: string) => string;
  onChange: (ids: string[]) => void;
  onReset: () => void;
  customized: boolean;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange(arrayMove(shown, shown.indexOf(String(active.id)), shown.indexOf(String(over.id))));
  };

  return (
    <div className="p-1">
      <div className="flex items-center justify-between gap-2 px-1 pb-1">
        <p className="min-w-0 truncate text-sm font-bold">{title}</p>
        {customized && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-primary hover:underline"
          >
            คืนค่าเริ่มต้น
          </button>
        )}
      </div>
      <p className="px-1 pb-2 text-[11px] text-muted-foreground">
        ลาก ⠿ เพื่อเรียงลำดับ · เอาติ๊กออกเพื่อซ่อนแถว
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={shown} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1">
            {shown.map((id) => (
              <SortableRow
                key={id}
                id={id}
                label={label(id)}
                onHide={() => onChange(shown.filter((x) => x !== id))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {hidden.length > 0 && (
        <>
          <p className="px-1 pb-1 pt-3 text-xs font-semibold text-muted-foreground">
            เพิ่มได้ (สเปกจาก lg.com/th ตามประเภทสินค้า)
          </p>
          <ul className="space-y-0.5">
            {hidden.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={false}
                  onClick={() => onChange([...shown, id])}
                  className="flex min-h-9 w-full items-center gap-2 rounded-lg py-1 pl-8 pr-1.5 text-left text-sm hover:bg-muted"
                >
                  <CheckBox on={false} />
                  <span className="min-w-0 truncate">{label(id)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Toggle<T extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  items: readonly { value: T; label: string }[];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid shrink-0 grid-flow-col gap-1 rounded-xl bg-muted p-1"
    >
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            "h-9 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors",
            value === it.value
              ? "bg-white text-primary shadow ring-1 ring-primary/40"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/**
 * "ภาพ / PDF": pick one of the infographic designs, see it with the real order, then download
 * it as PDF or PNG (or share straight to LINE etc. on phones that support sharing files).
 */
export function InfographicDialog({
  open,
  onOpenChange,
  data,
  onExport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: InfographicData | null;
  onExport?: (detail: { template: string; format: Format; scope: Scope; device: Device }) => void;
}) {
  const [templateId, setTemplateId] = useState<InfographicTemplate["id"]>("poster");
  const template = infographicTemplates.find((t) => t.id === templateId)!;
  // "รวม": one image of the whole order · "แยก": one image per product line, priced per unit.
  const [scope, setScope] = useState<Scope>("all");
  // Most images are sent from phones, so mobile is the default.
  const [device, setDevice] = useState<Device>("mobile");
  const hasDevice = !!template.mobileWidth;
  const compare = template.id === "compare";
  // Compare has its own pages (one per category, 4 products each); รวม/แยก does not apply.
  const canSplit = !compare && !!data && (data.products.length > 1 || data.units > 1);
  const split = canSplit && scope === "each";
  // Compare image rows (prices and specs), per product type: the table as before by default;
  // the staff can add sheet specs, hide rows and drag them into another order.
  // A TV image only offers TV specs, a water purifier image only water purifier specs.
  const [rowOrders, setRowOrders] = useState<Record<string, string[]>>({});
  const comparePages = data && compare ? compareInfographicData(data) : [];
  const rowsOf = (page: InfographicData) => {
    const category = page.products[0]?.category ?? "";
    const defaults = defaultCompareRows(
      specOrder.filter((l) => page.products.some((p) => productSpecs(p)[l])),
    ).filter(
      (id) =>
        (id !== "price:saving" || page.products.some((p) => p.schedule.savings > 0)) &&
        (id !== "price:promo" || page.products.some((p) => p.promotion.length > 0)),
    );
    const all = [...defaults, ...sheetLabels(page.products.map((p) => p.model)).map((l) => SHEET_PREFIX + l)];
    const custom = rowOrders[category];
    const shown = (custom ?? defaults).filter((id) => all.includes(id));
    const label = (id: string) =>
      isPriceRow(id)
        ? PRICE_ROWS[id]
        : id.startsWith(SHEET_PREFIX)
          ? id.slice(SHEET_PREFIX.length)
          : specLabelFor(id as SpecLabel, category);
    return {
      category,
      shown,
      hidden: all.filter((id) => !shown.includes(id)),
      label,
      customized: !!custom,
    };
  };
  const setRowsFor = (category: string, ids: string[] | null) =>
    setRowOrders((cur) => {
      const next = { ...cur };
      if (ids) next[category] = ids;
      else delete next[category];
      return next;
    });
  const pages = !data
    ? []
    : compare
      ? comparePages.map((p) => ({ ...p, specRows: rowsOf(p).shown }))
      : split
        ? splitInfographicData(data)
        : [data];
  const nodes = useRef<(HTMLDivElement | null)[]>([]);
  // Several images (แยกรายเครื่อง / compare): untick the ones not wanted; the rest are downloaded.
  const pageKey = (page: InfographicData) =>
    `${template.id}|${page.products.map((p) => p.model + p.contract).join("+")}`;
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const many = pages.length > 1;
  const chosen = pages
    .map((page, i) => ({ page, i }))
    .filter(({ page }) => !many || !skipped.has(pageKey(page)));
  const toggleSkip = (key: string) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  // Callback ref: the dialog content mounts in a portal after the first effects run.
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  // Several images sit side by side in a swipe carousel; `active` is the one in view.
  const [track, setTrack] = useState<HTMLDivElement | null>(null);
  const [activeRaw, setActive] = useState(0);
  const active = Math.min(activeRaw, Math.max(0, pages.length - 1));
  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, i));
    track?.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
    setActive(next);
  };
  const [pngOpen, setPngOpen] = useState(false);
  const label = (page: InfographicData, i: number) =>
    compare
      ? `${page.products[0]?.category ?? ""} (${page.products.length} รุ่น)`
      : split
        ? (page.products[0]?.model ?? `ภาพ ${i + 1}`)
        : `ภาพ ${i + 1}`;
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (!stage) return;
    const update = () => setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [stage]);

  // Fit the whole design in the stage (the quote sheet fits the width and scrolls).
  const previewWidth = (() => {
    const pad = 48;
    const w = Math.max(0, stageSize.width - pad);
    if (!template.height) return Math.min(w, device === "mobile" && hasDevice ? 420 : 760);
    // Fixed-size images fit the slide height so a swipe shows the whole image.
    const h = Math.max(0, stageSize.height - pad);
    return Math.min(w, (h * template.width) / template.height);
  })();

  /** `only`: download just that one image (the button on each slide). */
  const run = async (kind: Format, only?: number) => {
    const list = only === undefined ? chosen : [{ i: only, page: pages[only] }];
    const targets = list.map(({ i }) => nodes.current[i]);
    if (!data || targets.length === 0 || targets.some((n) => !n) || busy) return;
    const nodesToRender = targets as HTMLDivElement[];
    setBusy(kind);
    setError(null);
    try {
      await document.fonts?.ready;
      if (kind === "pdf") {
        const first = list[0].page;
        saveBlob(await renderPdf(nodesToRender), fileName(template, first, "pdf", list.length > 1));
      } else {
        // One file per image; a short gap so the browser doesn't drop the later downloads.
        for (const [k, node] of nodesToRender.entries()) {
          saveBlob(await renderPng(node), fileName(template, list[k].page, "png"));
          await new Promise((r) => setTimeout(r, 400));
        }
      }
      onExport?.({ template: template.name, format: kind, scope: split ? "each" : "all", device });
    } catch (e) {
      console.error(e);
      setError("สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(null);
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[60] flex flex-col bg-white md:inset-4 md:rounded-2xl md:shadow-xl lg:inset-x-[max(1rem,calc((100vw-1200px)/2))]"
        >
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <ImageIcon className="size-5 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-base font-bold">
                ภาพ / PDF สำหรับส่งลูกค้า
              </DialogPrimitive.Title>
              <p className="truncate text-xs text-muted-foreground">
                เลือกแบบ → ดูตัวอย่างด้วยราคาจริงของรายการนี้ → ดาวน์โหลดไปใช้ใน LINE / Facebook / พิมพ์
              </p>
            </div>
            <DialogPrimitive.Close
              className="inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted"
              aria-label="ปิด"
            >
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>

          {data ? (
            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              {/* Template chooser */}
              <div
                role="radiogroup"
                aria-label="รูปแบบภาพ"
                className="flex shrink-0 gap-2 overflow-x-auto border-b border-border p-3 md:w-64 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r"
              >
                {infographicTemplates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={t.id === templateId}
                    onClick={() => setTemplateId(t.id)}
                    className={cn(
                      "flex w-[9.5rem] shrink-0 items-center gap-2 rounded-xl border p-2 text-left transition-colors md:w-full md:gap-3",
                      t.id === templateId
                        ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                        : "border-border hover:border-primary/40",
                    )}
                  >
                    <div className="pointer-events-none overflow-hidden rounded-md border border-border bg-white">
                      <Scaled
                        key={t.id}
                        template={t}
                        data={pages[0] ?? data}
                        device={device}
                        width={48}
                        maxHeight={86}
                      />
                    </div>
                    <div className="min-w-0 pr-1">
                      <p className="text-sm font-bold">{t.name}</p>
                      <p className="text-xs text-muted-foreground max-md:hidden">{t.use}</p>
                      <p className="text-[11px] text-muted-foreground">{t.size}</p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Preview */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {(canSplit || hasDevice) && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                    {canSplit && (
                      <Toggle
                        label="ภาพรวมหรือแยกรายเครื่อง"
                        value={scope}
                        onChange={setScope}
                        items={[
                          { value: "all", label: `รวมทุกเครื่อง (${data.units})` },
                          { value: "each", label: `แยกรายเครื่อง (${data.products.length} ภาพ)` },
                        ]}
                      />
                    )}
                    {hasDevice && (
                      <Toggle
                        label="ขนาดภาพ"
                        value={device}
                        onChange={setDevice}
                        items={[
                          { value: "mobile", label: "มือถือ" },
                          { value: "desktop", label: "คอม / พิมพ์" },
                        ]}
                      />
                    )}
                    <p className="hidden shrink-0 text-xs text-muted-foreground lg:block">
                      {split ? "ราคาต่อ 1 เครื่อง · PDF รวมทุกภาพในไฟล์เดียว" : "ยอดรวมทุกเครื่องในภาพเดียว"}
                      {hasDevice &&
                        (device === "mobile"
                          ? " · ภาพแคบ ตัวใหญ่ อ่านในแชทง่าย"
                          : " · ภาพกว้าง สำหรับจอคอม/พิมพ์")}
                    </p>
                  </div>
                )}
                <div ref={setStage} className="relative min-h-0 min-w-0 flex-1 bg-[hsl(36_20%_93%)]">
                  {compare && pages.length === 0 && (
                    <p className="mx-auto max-w-sm px-4 py-16 text-center text-sm text-muted-foreground">
                      แบบเปรียบเทียบต้องมีสินค้าประเภทเดียวกันอย่างน้อย 2 รุ่นในรายการ (เช่น แอร์ 2 รุ่น หรือ
                      ตู้เย็น 2 รุ่น)
                    </p>
                  )}
                  {previewWidth > 0 && pages.length > 0 && (
                    <div
                      ref={setTrack}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
                      }}
                      className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
                    >
                      {pages.map((page, i) => {
                        return (
                          <div key={`${scope}-${i}`} className="relative h-full w-full shrink-0 snap-center">
                            <div className="h-full overflow-y-auto p-4">
                              <div className="mx-auto w-fit overflow-hidden rounded-lg shadow-lg">
                                <Scaled
                                  key={`${template.id}-${device}`}
                                  template={template}
                                  device={device}
                                  data={page}
                                  width={previewWidth}
                                  nodeRef={(el) => {
                                    nodes.current[i] = el;
                                  }}
                                />
                              </div>
                            </div>
                            {/* Floating tool on the compare image: pick / hide / reorder its spec rows. */}
                            {compare &&
                              (() => {
                                const r = rowsOf(page);
                                return (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        aria-label={`แถวในตาราง (${r.shown.length})`}
                                        className="absolute left-4 top-4 z-10 size-10 rounded-full bg-white px-0 shadow-md md:w-auto md:px-4"
                                      >
                                        <ListPlus />
                                        {/* Phones: icon only, so the floating tools don't cover the image. */}
                                        <span className="max-md:hidden">แถวในตาราง ({r.shown.length})</span>
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent
                                      side="bottom"
                                      align="start"
                                      className="z-[70] max-h-[70dvh] w-72 overflow-y-auto p-2"
                                    >
                                      <SpecPicker
                                        title={`แถวในตาราง · ${r.category}`}
                                        shown={r.shown}
                                        hidden={r.hidden}
                                        label={r.label}
                                        onChange={(ids) => setRowsFor(r.category, ids)}
                                        onReset={() => setRowsFor(r.category, null)}
                                        customized={r.customized}
                                      />
                                    </PopoverContent>
                                  </Popover>
                                );
                              })()}
                            {/* Top-right of each slide: download just this image as PNG. */}
                            {many && (
                              <Button
                                type="button"
                                onClick={() => void run("png", i)}
                                disabled={!!busy}
                                aria-label={`โหลดรูปนี้ ${label(page, i)} เป็น PNG`}
                                className="absolute right-4 top-4 z-10 size-10 rounded-full px-0 shadow-md md:w-auto md:px-4"
                              >
                                {busy === "png" ? <Loader2 className="animate-spin" /> : <Download />}
                                <span className="max-md:hidden">โหลดรูปนี้ (PNG)</span>
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {many && (
                    <>
                      <button
                        type="button"
                        aria-label="ภาพก่อนหน้า"
                        onClick={() => goTo(active - 1)}
                        disabled={active === 0}
                        className="absolute left-2 top-1/2 z-10 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md disabled:opacity-0"
                      >
                        <ChevronLeft className="size-6" />
                      </button>
                      <button
                        type="button"
                        aria-label="ภาพถัดไป"
                        onClick={() => goTo(active + 1)}
                        disabled={active === pages.length - 1}
                        className="absolute right-2 top-1/2 z-10 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md disabled:opacity-0"
                      >
                        <ChevronRight className="size-6" />
                      </button>
                    </>
                  )}
                </div>
                {many && (
                  <div className="flex items-center gap-3 border-t border-border bg-white px-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-semibold">
                      ภาพ {active + 1}/{pages.length} · {label(pages[active], active)}
                    </span>
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="เลื่อนไปภาพ">
                      {pages.map((page, i) => (
                        <button
                          key={i}
                          type="button"
                          role="tab"
                          aria-selected={i === active}
                          aria-label={`ไปภาพ ${i + 1}`}
                          onClick={() => goTo(i)}
                          className={cn(
                            "h-2.5 rounded-full transition-all",
                            i === active ? "w-6 bg-primary" : "w-2.5",
                            i !== active &&
                              (skipped.has(pageKey(page)) ? "bg-muted-foreground/25" : "bg-primary/40"),
                          )}
                        />
                      ))}
                    </div>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      เลือก {chosen.length}/{pages.length}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 border-t border-border p-3">
                  {error && <p className="w-full text-sm text-red-700">{error}</p>}
                  <Button
                    onClick={() => run("pdf")}
                    disabled={!!busy || chosen.length === 0}
                    className="h-12 flex-1 sm:flex-none sm:px-6"
                  >
                    {busy === "pdf" ? <Loader2 className="animate-spin" /> : <FileText />} ดาวน์โหลด PDF
                    {many && ` (${chosen.length} หน้า)`}
                  </Button>
                  {many ? (
                    <Popover open={pngOpen} onOpenChange={setPngOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          disabled={!!busy}
                          className="h-12 flex-1 sm:flex-none sm:px-6"
                        >
                          {busy === "png" ? <Loader2 className="animate-spin" /> : <Download />} รูปภาพ PNG (
                          {chosen.length}/{pages.length})
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent side="top" align="end" className="z-[70] w-80 p-0">
                        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                          <p className="text-sm font-bold">เลือกรูปที่จะดาวน์โหลด</p>
                          <button
                            type="button"
                            className="text-sm font-semibold text-primary hover:underline"
                            onClick={() =>
                              setSkipped(
                                chosen.length === pages.length ? new Set(pages.map(pageKey)) : new Set(),
                              )
                            }
                          >
                            {chosen.length === pages.length ? "ไม่เลือกเลย" : "เลือกทั้งหมด"}
                          </button>
                        </div>
                        <ul className="max-h-[50dvh] overflow-y-auto p-2">
                          {pages.map((page, i) => {
                            const key = pageKey(page);
                            const on = !skipped.has(key);
                            return (
                              <li key={key}>
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={on}
                                  onClick={() => toggleSkip(key)}
                                  className={cn(
                                    "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted",
                                    i === active && "bg-primary/5",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "inline-flex size-5 shrink-0 items-center justify-center rounded border-2",
                                      on
                                        ? "border-primary bg-primary text-white"
                                        : "border-muted-foreground/40",
                                    )}
                                  >
                                    {on && <Check className="size-4" strokeWidth={3} />}
                                  </span>
                                  <span className="pointer-events-none overflow-hidden rounded border border-border bg-white">
                                    <Scaled
                                      key={`${template.id}-${device}-thumb`}
                                      template={template}
                                      device={device}
                                      data={page}
                                      width={44}
                                      maxHeight={64}
                                    />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold">
                                      {label(page, i)}
                                    </span>
                                    <span className="text-xs text-muted-foreground">ภาพ {i + 1}</span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                        <div className="border-t border-border p-2">
                          <Button
                            className="h-11 w-full"
                            disabled={!!busy || chosen.length === 0}
                            onClick={() => {
                              setPngOpen(false);
                              void run("png");
                            }}
                          >
                            <Download /> ดาวน์โหลด {chosen.length} รูป
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => run("png")}
                      disabled={!!busy}
                      className="h-12 flex-1 sm:flex-none sm:px-6"
                    >
                      {busy === "png" ? <Loader2 className="animate-spin" /> : <Download />} รูปภาพ PNG
                    </Button>
                  )}
                  <p className="hidden text-xs text-muted-foreground sm:ml-auto sm:block">
                    ใช้ราคา โปร และคอมโบตามที่ตั้งไว้บนหน้านี้
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-muted-foreground">
              ยังไม่มีสินค้าแบบผ่อนรายเดือนในรายการ เลือกสินค้าก่อนแล้วค่อยทำภาพ
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
