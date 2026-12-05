/**
 * Key specs for the compare image, read from the price-list detail lines (free text from the PDF):
 * capacity / size (คิว, กก., BTU, ลิตร, นิ้ว…), type, energy rating, and body dimensions.
 * Only what is clearly there is returned; the compare table hides a row nobody has.
 */
export type SpecLabel = "ประเภท" | "ขนาด / ความจุ" | "ประหยัดไฟ" | "ขนาดตัวเครื่อง (มม.)";
export type ProductSpecs = Partial<Record<SpecLabel, string>>;

export const specOrder: SpecLabel[] = ["ประเภท", "ขนาด / ความจุ", "ประหยัดไฟ", "ขนาดตัวเครื่อง (มม.)"];

const DIMS = /\d[\d,.]*\s*x\s*\d[\d,.]*\s*x\s*\d[\d,.]*/i;
const clean = (text: string) => text.replace(/\s+/g, " ").trim();

function capacity(category: string, model: string, lines: string[]): string | undefined {
  for (const line of lines) {
    const size = line.match(/SIZE\s*:\s*(.+)/i);
    if (size) return clean(size[1]).replace(/(\d)\s*KG/i, "$1 กก.");
  }
  const wash = lines.find((l) => /ซัก\s*:?\s*\d/.test(l));
  if (wash) return clean(wash.replace(/ซัก\s*:\s*/, "ซัก "));
  // "11,942 Btu" (the PDF sometimes repeats it as "11.942 Btu" or "9200 Btu Btu").
  const btu = lines.map((l) => l.match(/([\d][\d,.]*)\s*Btu/i)?.[1]).find(Boolean);
  if (btu) return `${Number(btu.replace(/[,.]/g, "")).toLocaleString("en-US")} BTU`;
  if (/โทรทัศน์/.test(category)) {
    const inch = model.match(/^(?:OLED|QNED|NANO)?(\d{2,3})/i)?.[1];
    if (inch) return `${inch} นิ้ว`;
  }
  const inch = lines.map((l) => l.match(/(\d+(?:\.\d+)?)\s*(?:"|นิ้ว)/)?.[1]).find(Boolean);
  if (inch) return `${inch} นิ้ว`;
  const area = lines.map((l) => l.match(/พื้นที่การใช้งาน\s*([\d.]+\s*ตร\.ม\.)/)?.[1]).find(Boolean);
  if (area) return area;
  const litre = lines.map((l) => l.match(/(\d+(?:\.\d+)?)\s*ลิตร/)?.[1]).find(Boolean);
  if (litre) return `${litre} ลิตร`;
  const watt = lines.map((l) => l.match(/พลังเสียง\s*(\d+\s*W)/)?.[1]).find(Boolean);
  if (watt) return watt.replace(/\s+/g, "");
  return undefined;
}

export function productSpecs(item: { category: string; model: string; details: string[] }): ProductSpecs {
  const lines = item.details.map(clean).filter((l) => l && l !== "Subscription");
  const specs: ProductSpecs = {};

  // "(Side by Side) (InstaView)", "แอร์แบบ 4 ทิศทาง", "LG DUALCOOL AI".
  const type =
    lines.find((l) => /^\((?!.*(มม|mm|x\s*\d|กว้าง))[^)]*\)/i.test(l) && !/^\(\w+-\w+\+/.test(l)) ??
    lines.find((l) => /^แอร์แบบ|^LG (ARTCOOL|DUALCOOL)/i.test(l));
  // Colour / variant names ("Calming Beige", "S1 Refresh") are not a type.
  if (type && !/beige|refresh|^สี/i.test(type))
    specs["ประเภท"] = type
      .replace(/[()]/g, "")
      .replace("ทิ ศทำง", "ทิศทาง") // PDF text-extraction typo
      .replace(/\s+/g, " ")
      .trim();

  const size = capacity(item.category, item.model, lines);
  if (size) specs["ขนาด / ความจุ"] = size;

  const energy = lines.find((l) => /ประหยัดไฟ|SEER/i.test(l));
  if (energy) specs["ประหยัดไฟ"] = clean(energy.replace(/^Subscription\s*/i, ""));

  const dims = lines.map((l) => l.match(DIMS)?.[0]).find(Boolean);
  if (dims) specs["ขนาดตัวเครื่อง (มม.)"] = `${dims.replace(/\s*x\s*/gi, " × ")} มม.`;

  return specs;
}

/**
 * Row name as people say it for this kind of product: a TV has a screen size, an air-con
 * BTU, a fridge capacity — "ขนาด / ความจุ" alone reads wrong for most of them.
 */
export function specLabelFor(label: SpecLabel, category: string): string {
  if (label === "ขนาด / ความจุ") {
    if (/โทรทัศน์|มอนิเตอร์/.test(category)) return "ขนาดจอ";
    if (/ปรับอากาศ/.test(category)) return "ขนาด BTU";
    if (/ตู้เย็น/.test(category)) return "ความจุ";
    if (/Wash Tower|ซักอบ/i.test(category)) return "ความจุซัก / อบ";
    if (/ซักผ้า/.test(category)) return "ความจุซัก";
    if (/อบผ้า/.test(category)) return "ความจุอบ";
    if (/ฟอกอากาศ/.test(category)) return "พื้นที่ใช้งาน";
    if (/ลำโพง|ซาวด์บาร์/.test(category)) return "กำลังเสียง";
    if (/ลดความชื้น/.test(category)) return "ความจุถังน้ำ";
    return "ความจุ";
  }
  if (label === "ขนาดตัวเครื่อง (มม.)") {
    if (/ปรับอากาศ/.test(category)) return "ขนาดเครื่องภายใน";
    if (/โทรทัศน์/.test(category)) return "ขนาดไม่รวมขาตั้ง";
    return "ขนาดตัวเครื่อง";
  }
  if (label === "ประเภท") {
    if (/ตู้เย็น/.test(category)) return "ประเภทตู้เย็น";
    if (/ปรับอากาศ/.test(category)) return "รุ่น / แบบ";
    return "รุ่น / แบบ";
  }
  return label;
}
