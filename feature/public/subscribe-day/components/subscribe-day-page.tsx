import { ArrowRight, CalendarDays, Gift, Snowflake, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ImageFallback } from "@/components/image-fallback";
import { LineMark } from "@/components/line-mark";
import { Button } from "@/components/ui/button";
import { verifiedInstallPhotos } from "@/feature/public/products/components/wash-tower-reviews";
import { Snowfall, Wave, WinterHills } from "@/feature/public/subscribe-day/components/year-end-decor";
import { getSubscribeDayProducts } from "@/feature/public/subscribe-day/subscribe-day-products";
import { authorizedAgent, createPageMetadata, siteConfig, type Product } from "@/lib/site";
import { isSubscribeDayActive, subscribeDayCampaign } from "@/lib/subscribe-day";
import { getSubscriptionFirstBillPrice } from "@/lib/subscription-starting-prices";
import { subscribeDayImage } from "@/lib/subscribe-day-image";

/**
 * @why The page redirects away when the campaign ends, so it should not linger in search results.
 */
export const metadata: Metadata = {
  ...createPageMetadata({
    title: "LG Subscribe December Special Combo Promotion ลดเพิ่ม 10% | 8 – 31 ธ.ค. 69",
    description:
      "LG Subscribe December Special Combo Promotion ลูกค้าเก่า Subscribe ตั้งแต่ 1 เครื่องขึ้นไป ลดเพิ่ม 10% ลูกค้าใหม่ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป ลดเพิ่ม 10% โปรโมชัน 8 ธ.ค. 69 – 31 ธ.ค. 69 เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด เฉพาะรุ่นที่ร่วมรายการ",
    path: subscribeDayCampaign.path,
  }),
  robots: { index: false, follow: true },
};

/**
 * @why Same order and wording as the poster: existing customers first.
 */
const offers = [
  { customer: "ลูกค้าเก่า", condition: "เมื่อ Subscribe ตั้งแต่ 1 เครื่องขึ้นไป" },
  { customer: "ลูกค้าใหม่", condition: "เมื่อ Subscribe ตั้งแต่ 2 เครื่องขึ้นไป" },
] as const;

const promises = ["จ่ายคุ้ม", "คุ้มครองครบ", "ครบเครื่องคุณภาพ"] as const;

const categories = [
  { label: "เครื่องซักผ้าและอบผ้า", category: "เครื่องซักผ้าและอบผ้า" },
  { label: "ตู้เย็น", category: "ตู้เย็น" },
  { label: "แอร์", category: "เครื่องปรับอากาศ" },
  { label: "เครื่องกรองน้ำ", category: "เครื่องกรองน้ำ" },
  { label: "เครื่องฟอกอากาศ", category: "เครื่องฟอกอากาศ" },
  { label: "เครื่องลดความชื้น", category: "เครื่องลดความชื้น" },
  { label: "เครื่องล้างจาน", category: "เครื่องล้างจาน" },
  { label: "ทีวีและเครื่องเสียง", category: "ทีวีและเครื่องเสียง" },
] as const;

const steps = [
  { title: "เลือกสินค้าที่สนใจ", text: "ดูรุ่นและรายละเอียดในหน้าสินค้า" },
  { title: "แอดไลน์", text: `แจ้งรุ่นที่สนใจทาง LINE ${siteConfig.lineId}` },
  { title: "ตรวจสอบเงื่อนไข", text: "เจ้าหน้าที่ยืนยันรุ่นที่ร่วมรายการและส่วนลดให้" },
] as const;

const baht = (price: number) => `฿${price.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`;

function categoryHref(category: string) {
  return `/products/?category=${encodeURIComponent(category)}`;
}

function ProductPrice({ product }: { product: Product }) {
  const firstBill = getSubscriptionFirstBillPrice(product.model);
  if (firstBill === null) {
    if (product.monthlyPrice === null) return null;
    return (
      <span className="text-sm font-bold text-red-700">เริ่มต้น {baht(product.monthlyPrice)}/เดือน</span>
    );
  }
  const discount = subscribeDayCampaign.maxDiscountPercent;
  return (
    <span className="grid gap-0.5">
      <span className="text-xs font-semibold text-neutral-600">เดือนแรก</span>
      <span className="text-2xl font-black leading-none text-red-700">
        {baht((firstBill * (100 - discount)) / 100)}
      </span>
      <span className="text-xs font-semibold text-red-700">
        จาก {baht(firstBill)} ลดเพิ่ม {discount}%
      </span>
      {product.monthlyPrice !== null ? (
        <span className="text-xs text-neutral-600">ราคาปกติ {baht(product.monthlyPrice)}/เดือน</span>
      ) : null}
    </span>
  );
}

function LineButton({ className }: { className?: string }) {
  return (
    <Button asChild size="lg" className={className}>
      <a href={siteConfig.lineUrl} target="_blank" rel="noreferrer">
        <LineMark className="size-5" />
        {subscribeDayCampaign.ctaLabel.replace("กดปุ่มนี้เพื่อ", "")}
      </a>
    </Button>
  );
}

/**
 * @why A cached copy would outlive the campaign, so the date is checked on every request.
 */
export default async function SubscribeDayPage({
  searchParams,
}: {
  searchParams: Promise<{ kw?: string | string[] }>;
}) {
  await connection();
  if (!isSubscribeDayActive()) redirect("/");

  const { kw } = await searchParams;
  const { label, category, products } = getSubscribeDayProducts(typeof kw === "string" ? kw : undefined);

  return (
    <div className="bg-[#fdf2f4] text-[#3b0a0a]">
      <header className="relative isolate overflow-hidden bg-[linear-gradient(180deg,#3f3488_0%,#5a4aa6_35%,#7d68bf_65%,#c79bd3_100%)] text-white">
        <Snowfall className="absolute inset-0 -z-10 size-full text-white/40" />
        <WinterHills className="absolute inset-x-0 bottom-0 -z-10 h-32 w-full sm:h-44" />
        <div className="container-page grid items-center gap-10 pb-20 pt-10 sm:pb-24 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-14 lg:pt-16 lg:pb-40">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-red-500 to-red-700 px-4 py-2 text-base font-black text-white shadow-[0_6px_16px_rgba(60,0,40,0.35)] ring-2 ring-amber-300 sm:text-lg">
              <Gift aria-hidden="true" className="size-5" />
              December Special Combo Promotion
            </p>
            <h1 className="mt-5 font-black leading-tight">
              <span className="block text-5xl [text-shadow:0_3px_12px_rgba(30,10,70,0.45)] sm:text-6xl">LG Subscribe</span>
              <span className="mt-3 inline-block rounded-2xl bg-gradient-to-b from-red-600 to-red-800 px-5 py-2 text-4xl text-amber-200 shadow-[0_8px_20px_rgba(60,0,40,0.4)] ring-4 ring-amber-300 sm:text-5xl">
                <span className="whitespace-nowrap">คอมโบส่งท้ายปี</span>{" "}
                <span className="whitespace-nowrap">ลดเพิ่ม {subscribeDayCampaign.maxDiscountPercent}%</span>
              </span>
              <span className="mt-4 block text-2xl font-bold [text-shadow:0_2px_8px_rgba(30,10,70,0.45)] sm:text-3xl">ทั้งลูกค้าเก่าและลูกค้าใหม่</span>
            </h1>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-lg font-bold text-red-700 shadow-[0_6px_16px_rgba(30,10,70,0.3)] ring-2 ring-red-600">
              <CalendarDays aria-hidden="true" className="size-5" />
              โปรโมชัน {subscribeDayCampaign.dateLabel}
            </p>
            <p className="mt-4 max-w-xl leading-7 text-white/90">
              ลูกค้าเก่าและลูกค้าใหม่รับส่วนลดเพิ่ม {subscribeDayCampaign.maxDiscountPercent}% เมื่อ Subscribe ตามจำนวนเครื่องที่กำหนด เฉพาะรุ่นที่ร่วมรายการ
            </p>
            <p className="mt-3 max-w-xl rounded-xl bg-white/15 px-4 py-3 text-sm leading-6 text-white ring-1 ring-white/25">
              สมัครผ่านคุณ{authorizedAgent.nameTh} ตัวแทนขาย LG Subscribe ที่ได้รับอนุญาต รหัส {authorizedAgent.code}{" "}
              (ไม่ใช่ LG Electronics) ·{" "}
              <Link href={authorizedAgent.path} className="font-semibold underline underline-offset-2 hover:text-amber-200">
                ตรวจสอบสถานะตัวแทน
              </Link>
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <LineButton className="bg-white text-red-700 shadow-[0_4px_0_#3f3488] hover:bg-red-50" />
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/60 bg-[#3f3488]/70 text-white hover:bg-[#3f3488] hover:text-white"
              >
                <Link href="/products/">
                  ดูสินค้าทั้งหมด
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-md">
            <Image
              {...subscribeDayImage}
              unoptimized
              alt={subscribeDayCampaign.alt}
              priority
              className="w-full rounded-2xl shadow-[0_24px_48px_rgba(30,10,70,0.5)] ring-4 ring-amber-300"
            />
          </div>
        </div>
        <Wave className="absolute inset-x-0 bottom-0 h-10 w-full text-[#fdf2f4] sm:h-14" />
      </header>

      <section className="container-page py-12 sm:py-16" aria-labelledby="subscribe-day-offers">
        <h2 id="subscribe-day-offers" className="text-3xl font-bold sm:text-4xl">
          รับส่วนลดอย่างไร
        </h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {offers.map((offer) => (
            <article
              key={offer.customer}
              className="relative overflow-hidden rounded-2xl border-4 border-red-600 bg-gradient-to-br from-white via-[#fff8f2] to-[#ffe9dc] p-6 shadow-[0_8px_24px_rgba(185,28,28,0.18)] ring-4 ring-amber-200 sm:p-8"
            >
              <Snowflake aria-hidden="true" className="absolute -right-4 -top-4 size-24 text-violet-100" />
              <p className="relative inline-flex rounded-full bg-gradient-to-b from-red-500 to-red-700 px-5 py-1 text-2xl font-black text-white shadow-[0_4px_0_#991b1b] ring-2 ring-amber-300">
                {offer.customer}
              </p>
              <p className="relative mt-3 text-lg font-semibold">{offer.condition}</p>
              <p className="relative mt-2 text-6xl font-black text-red-600">
                <span className="mr-2 align-middle text-2xl font-bold">ลดเพิ่ม</span>
                {subscribeDayCampaign.maxDiscountPercent}%
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="container-page pb-12 sm:pb-16" aria-labelledby="subscribe-day-everything">
        <div className="relative overflow-hidden rounded-3xl border-y-4 border-amber-300 bg-[linear-gradient(135deg,#991b1b,#c8102e_55%,#dc2626)] p-6 text-white shadow-[0_12px_32px_rgba(153,27,27,0.3)] sm:p-10">
          <Snowfall className="absolute inset-0 size-full text-white/20" />
          <p className="relative inline-flex items-center gap-2 text-lg font-bold text-amber-200">
            <Sparkles aria-hidden="true" className="size-5" />
            ส่งท้ายปีกับ LG Subscribe
          </p>
          <h2 id="subscribe-day-everything" className="relative mt-2 text-4xl font-black leading-tight sm:text-5xl">
            LG has Everything
          </h2>
          <ul className="relative mt-5 flex flex-wrap gap-3">
            {promises.map((item) => (
              <li key={item} className="rounded-full bg-white/15 px-4 py-2 text-lg font-bold ring-1 ring-white/30">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page pb-12 sm:pb-16" aria-labelledby="subscribe-day-products">
        <h2 id="subscribe-day-products" className="text-3xl font-bold sm:text-4xl">
          {label ? `${label}แนะนำ` : "สินค้าแนะนำ"}
        </h2>
        <p className="mt-3 text-[#3b0a0a]/80">ราคาหลังลดเมื่อ Subscribe ตามเงื่อนไขโปร ใช้กับรุ่นที่ร่วมรายการเท่านั้น สอบถามรุ่นที่ร่วมรายการได้ทาง LINE</p>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {products.map((product) => (
            <li key={product.slug}>
              <Link
                href={`/products/${product.slug}/`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white text-[#3b0a0a] shadow-sm ring-1 ring-violet-100 transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <ImageFallback
                  label={`${product.promotionImage ? "ภาพโปรโมชัน" : "ภาพสินค้า"} ${product.name}`}
                  src={product.promotionImage ?? product.image}
                  aspect="square"
                  sizes="(max-width: 1024px) 50vw, 280px"
                  fit="contain"
                  className="rounded-none border-0"
                />
                <span className="flex flex-1 flex-col gap-1 border-t border-red-50 p-3 sm:p-4">
                  <span className="line-clamp-3 text-sm font-bold leading-6 group-hover:text-red-700 sm:text-base">
                    {product.name}
                  </span>
                  <span className="text-xs font-semibold text-neutral-600">{product.model}</span>
                  <span className="mt-auto pt-2">
                    <ProductPrice product={product} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Button
          asChild
          size="lg"
          variant="outline"
          className="mt-6 w-full border-red-200 bg-white text-[#3b0a0a] hover:bg-red-50 hover:text-[#3b0a0a] sm:w-auto"
        >
          <Link href={category ? categoryHref(category) : "/products/"}>
            {label ? `ดู${label}ทุกรุ่น` : "ดูสินค้าทุกรุ่น"}
            <ArrowRight />
          </Link>
        </Button>
        <p className="mt-4 text-sm text-[#3b0a0a]/70">ราคาตาม Price List เดือนธันวาคม 2569</p>
      </section>

      <section className="container-page pb-12 sm:pb-16" aria-labelledby="subscribe-day-reviews">
        <h2 id="subscribe-day-reviews" className="text-3xl font-bold sm:text-4xl">
          รีวิวการติดตั้งจากลูกค้า
        </h2>
        <p className="mt-3 text-[#3b0a0a]/80">LG WashTower WT1410NHEG จัดส่งและติดตั้งถึงบ้านลูกค้า</p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {verifiedInstallPhotos.map((photo) => (
            <figure key={photo.src} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-red-50">
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 50vw, 25vw"
                className="object-cover"
              />
            </figure>
          ))}
        </div>
      </section>

      <section className="bg-[#f1ecfa]" aria-labelledby="subscribe-day-categories">
        <div className="container-page py-12 sm:py-16">
          <h2 id="subscribe-day-categories" className="text-3xl font-bold sm:text-4xl">
            เลือกดูสินค้าตามหมวด
          </h2>
          <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((item) => (
              <li key={item.category}>
                <Link
                  href={categoryHref(item.category)}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-violet-200 bg-white px-4 py-3 font-semibold transition-colors hover:border-red-400 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  {item.label}
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16" aria-labelledby="subscribe-day-steps">
        <h2 id="subscribe-day-steps" className="text-3xl font-bold sm:text-4xl">
          ขั้นตอนรับโปร
        </h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-red-100 bg-white p-6">
              <span className="grid size-10 place-items-center rounded-full bg-gradient-to-b from-red-500 to-red-700 font-black text-white ring-2 ring-amber-300">
                {index + 1}
              </span>
              <p className="mt-4 text-xl font-bold">{step.title}</p>
              <p className="mt-2 leading-7 text-[#3b0a0a]/80">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="relative mt-10 flex flex-col items-start gap-5 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#3f3488,#5a4aa6_45%,#c8102e)] p-6 text-white ring-4 ring-amber-300 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <Snowflake aria-hidden="true" className="absolute -bottom-6 -right-6 size-24 opacity-30" />
          <p className="text-2xl font-bold">โปรถึง {subscribeDayCampaign.endLabel} สนใจแอดไลน์ได้เลย</p>
          <LineButton className="relative bg-white text-red-700 hover:bg-red-50" />
        </div>
        <p className="mt-6 text-sm text-[#3b0a0a]/70">*เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด | เฉพาะรุ่นที่ร่วมรายการ</p>
      </section>
    </div>
  );
}
