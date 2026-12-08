export type ProductIndexState = "indexed" | "not_indexed" | "error" | "unchecked";

export type ProductSearchQuery = {
  query: string;
  impressions: number;
  clicks: number;
  position: number;
  isModelQuery: boolean;
};

export type ProductSearchRow = {
  slug: string;
  path: string;
  model: string;
  name: string;
  category: string;
  indexState: ProductIndexState;
  coverageState: string | null;
  lastCrawlTime: string | null;
  firstIndexedAt: string | null;
  inspectedAt: string | null;
  error: string | null;
  impressions: number;
  clicks: number;
  /** อันดับเฉลี่ย (ถ่วงด้วย impressions) ของคำค้นที่มีชื่อรุ่น 7 วันล่าสุดที่มีข้อมูล */
  modelPosition: number | null;
  /** อันดับเดียวกันของ 7 วันก่อนหน้านั้น — เทียบว่าดีขึ้นหรือแย่ลง */
  modelPositionPrevious: number | null;
  topQueries: ProductSearchQuery[];
};

export type IndexCoveragePoint = {
  date: string;
  totalUrls: number;
  indexedUrls: number;
  productUrls: number;
  productIndexed: number;
};

export type ProductSearchOverview = {
  configured: boolean;
  lastInspectedAt: string | null;
  lastQueryDate: string | null;
  coverage: IndexCoveragePoint[];
  rows: ProductSearchRow[];
};
