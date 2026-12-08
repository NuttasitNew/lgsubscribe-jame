import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import type { Product } from "@/lib/site";

type ProductModelFaqProps = {
  heading: string;
  codes: string[];
  items: { question: string; answer: string }[];
  related: Product[];
  category: string;
};

/**
 * @description บล็อกท้ายหน้าสินค้า: รหัสรุ่นทุกแบบ + คำถามรายรุ่น + รุ่นใกล้เคียงในหมวดเดียวกัน
 * @why ลิงก์รุ่นใกล้เคียงเป็นเส้นทางให้ Googlebot เดินถึงหน้ารุ่นอื่น (ก่อนหน้านี้หน้ารุ่นถูกลิงก์จาก /products/ ที่เดียว)
 */
export function ProductModelFaq({ heading, codes, items, related, category }: ProductModelFaqProps) {
  return (
    <section className="section-space bg-white" aria-labelledby="product-model-faq-title">
      <div className="container-page grid gap-12">
        <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-20">
          <div>
            <p className="eyebrow">รหัสรุ่น</p>
            <h2 id="product-model-faq-title" className="mt-4 text-3xl font-bold leading-tight text-neutral-950 sm:text-4xl">
              คำถามเกี่ยวกับ {heading}
            </h2>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="รหัสรุ่นที่ใช้ค้นหา">
              {codes.map((code) => (
                <li
                  key={code}
                  className="rounded-full border border-black/10 bg-[#f4f1ed] px-3 py-1.5 font-mono text-xs font-semibold text-neutral-700"
                >
                  {code}
                </li>
              ))}
            </ul>
          </div>
          <dl className="grid gap-4">
            {items.map((item) => (
              <div key={item.question} className="rounded-2xl border border-black/10 p-6">
                <dt className="text-lg font-bold text-neutral-950">{item.question}</dt>
                <dd className="mt-2 text-sm leading-7 text-neutral-600">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </div>

        {related.length ? (
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-2xl font-bold text-neutral-950">รุ่นอื่นในหมวด{category}</h2>
              <Link href="/products/" className="text-sm font-semibold text-red-700 hover:underline">
                ดูสินค้าทั้งหมด
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((product) => (
                <ProductCard key={product.slug} product={product} detailHref={`/products/${product.slug}/`} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
