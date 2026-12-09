import type { Metadata } from "next";
import { ContactCta } from "@/components/contact-cta";
import { GeneratedIcon } from "@/components/generated-icon";
import { JsonLd } from "@/components/json-ld";
import { FaqAccordion } from "@/feature/public/faq/components/faq-accordion";
import { listPublishedFaqs } from "@/feature/public/faq/lib/published-faqs";
import { createPageMetadata, faqs } from "@/lib/site";

export const metadata: Metadata = createPageMetadata({
  title: "คำถามที่พบบ่อย LG Subscribe",
  description:
    "คำถามที่พบบ่อยเกี่ยวกับ LG Subscribe: คืออะไร ต่างจากการซื้ออย่างไร ต้องใช้เงินก้อนไหม ช่องทางชำระ รับประกัน และการโอนกรรมสิทธิ์เมื่อชำระครบ",
  path: "/faq/",
});

export default async function FaqPage() {
  const items = [...faqs, ...(await listPublishedFaqs())];
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  return (
    <>
      <JsonLd data={schema} />
      <header className="page-hero">
        <div className="container-page max-w-5xl text-center">
          <GeneratedIcon src="/images/generated/icon-consultation-v1.webp" alt="" className="mx-auto" />
          <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-red-400">FAQ LG Subscribe</p>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">คำถามที่พบบ่อยเกี่ยวกับ LG Subscribe</h1>
          <p className="mx-auto mt-5 max-w-3xl text-lg leading-8 text-white/65">
            รวมคำตอบเรื่องการสมัคร ช่องทางชำระเงิน การรับประกัน และกรรมสิทธิ์สินค้าเมื่อชำระครบตามสัญญา
          </p>
        </div>
      </header>

      <section className="section-space">
        <div className="container-page">
          <h2 className="sr-only">คำถามและคำตอบเกี่ยวกับบริการ LG Subscribe</h2>
          <FaqAccordion items={items} />
        </div>
      </section>
      <ContactCta />
    </>
  );
}
