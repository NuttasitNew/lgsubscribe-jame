import type { CompareDataset } from "../type/seo-keyword.type";

const OUR_BRAND = "LG Subscribe";
const MAX_CRITERIA = 3;

const hostLabel = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/**
 * @description ชื่อแหล่งอ้างอิงที่บอกได้ว่าแต่ละหน้ายืนยันข้อมูลอะไร เช่น "LG Subscribe: ค่าบริการเริ่มต้น, ระยะสัญญา (lg.com)"
 * @logic
 * - ไล่ทุกช่องในตารางเทียบและตารางเช่า vs ซื้อ ที่อ้าง URL นั้น แล้วรวมเป็น "แบรนด์: เกณฑ์" (เกณฑ์ไม่เกิน 3 ข้อ เกินต่อท้าย "ฯลฯ")
 * - ปิดท้ายด้วยชื่อโดเมนในวงเล็บ ให้คนอ่านรู้ว่าเป็นเว็บไหน
 * - ชื่อซ้ำกัน (เช่นสองหน้าของ lg.com ยืนยันเกณฑ์เดียวกัน) ต่อท้ายลำดับหน้า
 * - เรียงตามลำดับที่ปรากฏในตาราง (URL แรกที่ใช้ขึ้นก่อน)
 * @why เดิมใช้แค่ชื่อโดเมนเป็นชื่อแหล่ง หัวข้อ "แหล่งอ้างอิง" เลยขึ้น "lg.com" ซ้ำหลายบรรทัดจนอ่านไม่รู้เรื่อง
 */
export const buildSourceList = (dataset: Pick<CompareDataset, "brands" | "rows" | "buyVsRent">): CompareDataset["sources"] => {
  const supports = new Map<string, { brands: string[]; criteria: string[] }>();
  const note = (url: string | null | undefined, brand: string, criterion: string) => {
    if (!url) return;
    const entry = supports.get(url) ?? { brands: [], criteria: [] };
    if (!entry.brands.includes(brand)) entry.brands.push(brand);
    if (!entry.criteria.includes(criterion)) entry.criteria.push(criterion);
    supports.set(url, entry);
  };

  for (const row of dataset.rows)
    row.cells.forEach((cell, column) => note(cell.sourceUrl, dataset.brands[column] ?? OUR_BRAND, row.criterion));
  const buyVsRent = dataset.buyVsRent;
  if (buyVsRent) {
    if (buyVsRent.buy) note(buyVsRent.buy.sourceUrl, buyVsRent.buy.seller, `ราคาซื้อขาด ${buyVsRent.productName}`);
    for (const row of buyVsRent.rows) {
      note(row.cells[0]?.sourceUrl, OUR_BRAND, row.criterion);
      note(row.cells[1]?.sourceUrl, buyVsRent.buy?.seller ?? "ซื้อขาด", row.criterion);
    }
  }

  const seen = new Map<string, number>();
  return [...supports.entries()].map(([url, { brands, criteria }]) => {
    const listed = criteria.slice(0, MAX_CRITERIA).join(", ") + (criteria.length > MAX_CRITERIA ? " ฯลฯ" : "");
    const base = `${brands.join(", ")}: ${listed} (${hostLabel(url)})`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { title: count === 1 ? base : `${base} หน้า ${count}`, url };
  });
};
