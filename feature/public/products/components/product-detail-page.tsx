import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ContactCta } from "@/components/contact-cta";
import { ProductOrderCount } from "@/components/live-view-count";
import { GeneratedIcon } from "@/components/generated-icon";
import { JsonLd } from "@/components/json-ld";
import { ProductGallery } from "@/feature/public/products/components/product-gallery";
import { ProductCatalogBackLink } from "@/feature/public/products/components/product-catalog-back-link";
import { ProductSpecifications } from "@/feature/public/products/components/product-specifications";
import { WashTowerReviews } from "@/feature/public/products/components/wash-tower-reviews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { allProducts } from "@/lib/catalog-products";
import { getProductKnowledgeGuide } from "@/lib/product-knowledge";
import { getProductSpecificationRecord } from "@/lib/product-specifications";
import { buildProductGallery } from "@/lib/promotion-images";
import {
  buildProductModelFaq,
  buildProductSeoDescription,
  buildProductSeoHeading,
  buildProductSeoTitle,
  productModelAliases,
  productSearchModel,
} from "@/lib/product-seo";
import { createPageMetadata, siteConfig } from "@/lib/site";
import { ProductModelFaq } from "@/feature/public/products/components/product-model-faq";

type ProductPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return allProducts.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = allProducts.find((item) => item.slug === slug);
  if (!product) return {};
  return createPageMetadata({
    title: buildProductSeoTitle(product),
    description: buildProductSeoDescription(product),
    path: `/products/${product.slug}/`,
    image: product.image,
  });
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = allProducts.find((item) => item.slug === slug);
  if (!product) notFound();
  const specificationRecord = getProductSpecificationRecord(product.model);
  const structuredSpecifications =
    specificationRecord?.status === "verified"
      ? specificationRecord.groups.flatMap((group) =>
          group.items.map((item) => ({
            "@type": "PropertyValue",
            name: `${group.title} - ${item.label}`,
            value: item.value,
          })),
        )
      : [];

  const gallery = buildProductGallery(product);
  const heading = buildProductSeoHeading(product);
  const searchModel = productSearchModel(product);
  const modelCodes = productModelAliases(product).filter((alias) => !alias.includes(" "));
  const modelFaq = buildProductModelFaq(product, siteConfig.offerReviewedAt);
  const relatedProducts = allProducts
    .filter((item) => item.category === product.category && item.slug !== product.slug)
    .slice(0, 4);

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `LG ${searchModel} ${product.name}`,
    model: specificationRecord?.sourceModel ?? searchModel,
    mpn: product.officialModel ?? specificationRecord?.sourceModel ?? searchModel,
    sku: product.officialModel ?? searchModel,
    category: product.category,
    image: gallery.map((item) => `${siteConfig.url}${item.src}`),
    description: product.description,
    brand: { "@type": "Brand", name: "LG" },
    ...(structuredSpecifications.length ? { additionalProperty: structuredSpecifications } : {}),
    ...(product.monthlyPrice !== null
      ? {
          offers: {
            "@type": "Offer",
            url: `${siteConfig.url}/products/${product.slug}/`,
            priceCurrency: "THB",
            price: product.monthlyPrice,
            availability: "https://schema.org/InStock",
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: product.monthlyPrice,
              priceCurrency: "THB",
              unitText: "MONTH",
            },
          },
        }
      : {}),
  };

  const knowledgeGuide = getProductKnowledgeGuide(product.category);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "หน้าแรก", item: `${siteConfig.url}/` },
      { "@type": "ListItem", position: 2, name: "สินค้า", item: `${siteConfig.url}/products/` },
      {
        "@type": "ListItem",
        position: 3,
        name: heading,
        item: `${siteConfig.url}/products/${product.slug}/`,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: modelFaq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <>
      <JsonLd data={[productSchema, breadcrumbSchema, faqSchema]} />
      <nav
        aria-label="สินค้าที่กำลังดู"
        className="sticky top-[76px] z-30 border-b border-black/[0.07] bg-white/95 backdrop-blur-xl"
      >
        <div className="container-page flex h-14 items-center justify-between gap-3 sm:gap-4">
          <Suspense
            fallback={
              <Button asChild variant="ghost" className="-ml-3 shrink-0 text-muted-foreground">
                <Link href="/products/">
                  <span aria-hidden="true">←</span>สินค้าทั้งหมด
                </Link>
              </Button>
            }
          >
            <ProductCatalogBackLink />
          </Suspense>
          <p
            title={product.name}
            className="min-w-0 truncate text-right text-sm font-semibold text-neutral-950 sm:text-base"
          >
            {product.name}
          </p>
        </div>
      </nav>
      <section className="bg-white pb-16 pt-6 sm:pb-20 sm:pt-8 lg:pb-24 lg:pt-10">
        <div className="container-page">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-20">
            <div className="grid min-w-0 grid-cols-1 gap-4 lg:sticky lg:top-[132px] lg:self-start">
              <ProductGallery
                images={gallery}
                productName={product.name}
                model={product.model}
                countSession
              />
              <div className="rounded-2xl border border-black/10 bg-neutral-950 p-7 text-white">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-400">Product overview</p>
                <p className="mt-8 break-words [overflow-wrap:anywhere] text-3xl font-bold tracking-[-0.06em] text-white/60 sm:text-5xl">{product.model}</p>
                <dl className="mt-10 divide-y divide-white/10 border-y border-white/10 text-sm">
                  <div className="flex justify-between gap-4 py-4">
                    <dt className="shrink-0 text-white/60">หมวดสินค้า</dt>
                    <dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-semibold">{product.category}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-4">
                    <dt className="shrink-0 text-white/60">รุ่น</dt>
                    <dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-semibold">{product.model}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-4">
                    <dt className="shrink-0 text-white/60">ระยะสัญญา</dt>
                    <dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-semibold">
                      {product.contractMonths ? `${product.contractMonths} งวด` : "สอบถามล่าสุด"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
            <div className="min-w-0 break-words [overflow-wrap:anywhere]">
              <Badge className="bg-neutral-950">{product.category}</Badge>
              <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-red-700">
                {product.model}
              </p>
              <h1 className="mt-3 text-4xl font-bold leading-tight text-neutral-950 sm:text-5xl">
                {heading}
              </h1>
              <p className="mt-4 text-base font-medium leading-7 text-neutral-700">{product.name}</p>
              <p className="mt-6 text-lg leading-8 text-muted-foreground">{product.description}</p>

              {product.monthlyPrice !== null ? (
                <div className="mt-8 rounded-2xl border border-red-100 bg-red-50 p-6">
                  <p className="text-sm text-red-800">เริ่มต้น</p>
                  <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
                    <p className="text-4xl font-bold leading-none text-red-700">
                      ฿{product.monthlyPrice.toLocaleString("th-TH")}
                      <span className="text-base font-medium">/เดือน</span>
                    </p>
                    <ProductOrderCount
                      model={product.model}
                      className="text-red-800/80 [&_span]:text-red-800"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-8">
                  <ProductOrderCount model={product.model} />
                </div>
              )}

              <ul className="mt-8 grid gap-4">
                {product.highlights.map((highlight) => (
                  <li key={highlight} className="flex items-center gap-3 font-medium text-neutral-800">
                    <span className="grid size-6 place-items-center rounded-full bg-red-100 text-red-700">
                      <span aria-hidden="true">✓</span>
                    </span>
                    {highlight}
                  </li>
                ))}
              </ul>

              <div className="mt-9" data-cta="product_detail">
                <Button asChild size="lg" className="rounded-full bg-red-600 px-7 hover:bg-red-700">
                  <a href={siteConfig.lineUrl} target="_blank" rel="noreferrer">
                    สอบถามรุ่นนี้
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <WashTowerReviews model={product.model} />

      {specificationRecord ? (
        <ProductSpecifications model={product.model} record={specificationRecord} />
      ) : null}

      {knowledgeGuide ? (
        <section
          className="section-space border-y border-black/10 bg-[#f4f1ed]"
          aria-labelledby="product-knowledge-title"
        >
          <div className="container-page">
            <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-20">
              <div>
                <p className="eyebrow">คู่มือเลือก {knowledgeGuide.category}</p>
                <h2
                  id="product-knowledge-title"
                  className="mt-4 text-3xl font-bold leading-tight text-neutral-950 sm:text-4xl"
                >
                  ข้อมูลที่ควรรู้ก่อนตัดสินใจ
                </h2>
                <p className="mt-5 leading-8 text-neutral-600">{knowledgeGuide.summary}</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {knowledgeGuide.highlights.map((highlight) => (
                    <span
                      key={highlight}
                      className="rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
                    >
                      {highlight}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <article className="rounded-2xl border border-black/10 bg-white p-6">
                  <h3 className="text-lg font-bold text-neutral-950">เช็กก่อนเลือก</h3>
                  <ul className="mt-4 grid gap-3">
                    {knowledgeGuide.selectionCriteria.map((item) => (
                      <li key={item} className="flex gap-3 text-sm leading-6 text-neutral-600">
                        <span aria-hidden="true" className="font-bold text-red-700">
                          ✓
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </article>
                <article className="rounded-2xl border border-black/10 bg-white p-6">
                  <h3 className="text-lg font-bold text-neutral-950">ติดตั้งและดูแล</h3>
                  <ul className="mt-4 grid gap-3">
                    {knowledgeGuide.installation.map((item) => (
                      <li key={item} className="flex gap-3 text-sm leading-6 text-neutral-600">
                        <span aria-hidden="true" className="font-bold text-red-700">
                          •
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 border-t border-black/10 pt-4 text-sm leading-6 text-neutral-600">
                    {knowledgeGuide.care}
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section-space bg-neutral-950 text-white">
        <div className="container-page grid gap-6 md:grid-cols-3">
          {[
            {
              icon: "/images/generated/icon-protection-v1.webp",
              title:
                product.warrantyYears !== null
                  ? `คุ้มครองสูงสุด ${product.warrantyYears} ปี`
                  : "ระยะคุ้มครองตามแพ็กเกจ",
              text: "ระยะจริงขึ้นอยู่กับรุ่นและแพ็กเกจ",
            },
            {
              icon: "/images/generated/icon-expert-care-v1.webp",
              title: "บริการซ่อมบำรุง",
              text: "ตามรายการและรอบบริการในสัญญา",
            },
            {
              icon: "/images/generated/icon-document-v1.webp",
              title:
                product.contractMonths !== null
                  ? `${product.contractMonths} งวดในภาพอ้างอิง`
                  : "จำนวนงวดตามแบบฟอร์มคำสั่งซื้อ",
              text: "ตรวจสอบระยะเวลาจริงก่อนลงนาม",
            },
          ].map((item) => (
            <Card key={item.title} className="border-white/10 bg-white/5 text-white">
              <CardContent className="p-7">
                <GeneratedIcon src={item.icon} alt="" />
                <h2 className="mt-5 text-xl font-bold">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-white/60">{item.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <ProductModelFaq
        heading={`LG ${searchModel}`}
        codes={modelCodes}
        items={modelFaq}
        related={relatedProducts}
        category={product.category}
      />
      <ContactCta />
    </>
  );
}
