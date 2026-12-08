import type { Product } from "@/lib/site";

type ProductSeoSource = Pick<Product, "name" | "model" | "officialModel" | "monthlyPrice">;

const SHORT_NAME_MAX = 40;

/**
 * @description รหัสรุ่นแบบที่คนพิมพ์ค้นจริง — ส่วนหน้าจุดของรหัสทางการ (`GC-X257CMEW.AEPPLMT` → `GC-X257CMEW`)
 * @why Google autocomplete (ธ.ค. 2569) เจอทั้ง "gc x257cmew" และ "x257cmew" — ใช้รหัสเต็มที่มี prefix เป็นหลัก แล้วใส่รหัสสั้นใน alias
 */
export function productSearchModel(product: Pick<Product, "model" | "officialModel"> & { name?: string }): string {
  const model = product.model.toUpperCase();
  const base = product.officialModel?.split(".")[0]?.trim().toUpperCase();
  if (base && base.replace(/-/g, "").includes(model.replace(/-/g, ""))) return base;
  const prefixed = product.name
    ?.split(/\s+/)
    .map((word) => word.toUpperCase())
    .find((word) => /^[A-Z]{1,3}-/.test(word) && word.endsWith(`-${model}`));
  return prefixed ?? product.model;
}

/**
 * @description รหัสรุ่นทุกแบบที่ลูกค้าอาจพิมพ์ (ใช้ทั้งข้อความบนหน้าและจับคู่คำค้นจาก Search Console)
 * @usedBy feature/backoffice/seo/product-search (จับคู่ query → หน้ารุ่น)
 */
export function productModelAliases(product: Pick<Product, "model" | "officialModel"> & { name?: string }): string[] {
  const searchModel = productSearchModel(product);
  const aliases = [searchModel, product.model, searchModel.replace(/-/g, " "), product.officialModel ?? ""];
  return [...new Set(aliases.map((alias) => alias.trim().toUpperCase()).filter(Boolean))];
}

/**
 * @description ชื่อสินค้าแบบสั้น ไม่มีรหัสรุ่น/คำว่า LG/คำว่ารุ่น เพื่อให้ title ขึ้นต้นด้วย "LG + รหัสรุ่น" แล้วตามด้วยประเภทสินค้า
 * @logic ตัดเป็นคำ (แบ่งด้วยช่องว่าง) ให้ไม่เกิน {@link SHORT_NAME_MAX} ตัวอักษร — ไม่ตัดกลางคำ
 */
export function productShortName(product: ProductSeoSource): string {
  const modelTokens = new Set(
    productModelAliases(product).flatMap((alias) => [alias, alias.split(".")[0]]).map((token) => token.toUpperCase()),
  );
  const model = product.model.toUpperCase();
  const isModelWord = (word: string) => {
    const code = word.toUpperCase().replace(/[.,]+$/, "");
    const base = code.split(".")[0];
    return modelTokens.has(code) || modelTokens.has(base) || (base.length >= 6 && model.startsWith(base));
  };
  const words = product.name
    .replace(/[|]/g, " ")
    .split(/\s+/)
    .filter((word) => word && word !== "รุ่น" && word.toUpperCase() !== "LG" && !isModelWord(word));
  const kept: string[] = [];
  for (const word of words) {
    if ([...kept, word].join(" ").length > SHORT_NAME_MAX) break;
    kept.push(word);
  }
  while (kept.length > 1 && (DANGLING_WORDS.has(kept.at(-1)!) || /^[\d/]+$/.test(kept.at(-1)!))) kept.pop();
  return kept.join(" ") || words[0] || "";
}

/** คำที่ไม่ควรค้างท้ายชื่อสั้นหลังตัดความยาว ("…ระบบ", "…พร้อม", "…อบ 8") */
const DANGLING_WORDS = new Set(["ระบบ", "พร้อม", "และ", "ขนาด", "สำหรับ", "AI", "Dual", "DUAL", "อบ", "ซัก", "/"]);

/**
 * @description title หน้าสินค้า: `LG FX1414S2KA เครื่องซักผ้าฝาหน้า ความจุซัก 14 กก. ผ่อน ฿649/เดือน`
 * @why เดิม title ยาว ~140 ตัวอักษรและรหัสรุ่นจมกลางประโยค ขณะที่เว็บที่ติดอันดับคำค้นชื่อรุ่นขึ้นต้นด้วย "LG + รุ่น" และสั้น
 * @invariant ต้องขึ้นต้นด้วย `LG <รหัสรุ่น>` เสมอ — คำค้นหลักของหน้าสินค้าคือชื่อรุ่น
 */
export function buildProductSeoTitle(product: ProductSeoSource): string {
  const head = `LG ${productSearchModel(product)} ${productShortName(product)}`.trim();
  return product.monthlyPrice !== null
    ? `${head} ผ่อน ฿${product.monthlyPrice.toLocaleString("th-TH")}/เดือน`
    : `${head} ราคาผ่อนรายเดือน`;
}

/** @description หัวข้อ H1 หน้าสินค้า — รหัสรุ่น + ประเภทสินค้า (ชื่อเต็มแสดงเป็นบรรทัดรอง) */
export function buildProductSeoHeading(product: ProductSeoSource): string {
  return `LG ${productSearchModel(product)} ${productShortName(product)}`.trim();
}

/** @description meta description หน้าสินค้า — ขึ้นต้นด้วยรหัสรุ่นทุกแบบ ตามด้วยราคาและคำอธิบาย */
export function buildProductSeoDescription(product: ProductSeoSource & Pick<Product, "description">): string {
  const codes = productModelAliases(product).filter((alias) => !alias.includes(" "));
  const price =
    product.monthlyPrice !== null ? `ผ่อน LG Subscribe เริ่ม ฿${product.monthlyPrice.toLocaleString("th-TH")}/เดือน ` : "";
  return `LG ${codes.join(" / ")} ${price}${product.description} สอบถามตัวแทนขายที่ได้รับอนุญาต`;
}

type ProductFaqSource = ProductSeoSource & Pick<Product, "category" | "contractMonths" | "warrantyYears">;

/**
 * @description คำถาม-คำตอบรายรุ่น ประกอบจากข้อมูลจริงของรุ่นนั้น + เงื่อนไขกลางของ LG Subscribe (ไม่แต่งข้อมูลเพิ่ม)
 * @why ทำให้หน้าแต่ละรุ่นมีข้อความเฉพาะรุ่นที่ตรงกับคำค้น "<รุ่น> ราคา / ผ่อน <รุ่น>" แทนคำอธิบายที่คัดลอกจาก lg.com เหมือนเว็บตัวแทนอื่น
 * @invariant คำตอบต้องมาจากข้อมูลสินค้าหรือข้อความ FAQ กลางที่ตรวจแล้ว (`faqs` ใน lib/site.ts) เท่านั้น
 */
export function buildProductModelFaq(product: ProductFaqSource, reviewedAt: string) {
  const label = `LG ${productSearchModel(product)}`;
  const codes = productModelAliases(product).filter((alias) => !alias.includes(" "));
  return [
    {
      question: `${label} ผ่อนเดือนละเท่าไหร่?`,
      answer:
        product.monthlyPrice !== null
          ? `ผ่าน LG Subscribe เริ่มต้น ฿${product.monthlyPrice.toLocaleString("th-TH")}/เดือน${
              product.contractMonths ? ` (สัญญา ${product.contractMonths} งวด)` : ""
            } ตามข้อมูลโปรโมชันที่ตรวจล่าสุดเมื่อ ${reviewedAt} ราคาอาจเปลี่ยนตามรอบโปรโมชัน กรุณาตรวจสอบราคาล่าสุดกับตัวแทนก่อนสมัคร`
          : `ราคาผ่อนรายเดือนของ ${label} ขึ้นอยู่กับแพ็กเกจและรอบโปรโมชัน สอบถามราคาล่าสุดได้ทาง LINE ของตัวแทน`,
    },
    {
      question: `รหัสรุ่นเต็มของ ${label} คืออะไร?`,
      answer: `รุ่นนี้ใช้รหัส ${codes.join(" / ")} อยู่ในหมวด${product.category} ใช้รหัสนี้ตรวจสอบสเปกและการรับประกันกับ LG ได้`,
    },
    {
      question: `ผ่อน ${label} ต้องกันวงเงินบัตรเครดิตไหม?`,
      answer:
        "LG Subscribe ไม่ใช่การผ่อนแบบกันวงเงินบัตรเครดิตเต็มมูลค่าสินค้า และมีช่องทางชำระอื่น เช่น หักบัญชีธนาคารหรือบัตรเดบิต สำหรับช่องทางที่รองรับ เงื่อนไขเป็นไปตามแพ็กเกจ",
    },
    {
      question: `ถ้า ${label} เสียระหว่างสัญญาต้องทำอย่างไร?`,
      answer: `ติดต่อ LG เพื่อรับบริการตรวจสอบและซ่อมตามเงื่อนไขการรับประกันและแพ็กเกจ${
        product.warrantyYears !== null ? ` รุ่นนี้คุ้มครองสูงสุด ${product.warrantyYears} ปีตามแพ็กเกจ` : ""
      }`,
    },
  ];
}
