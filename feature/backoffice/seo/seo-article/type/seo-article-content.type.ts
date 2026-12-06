/**
 * @description โครงสร้างเนื้อหาบทความ SEO — เก็บใน SeoArticle.contentJson และเป็นโครงเดียวกับไฟล์
 *              content/blog/<slug>.json ที่ push ไป repo hurry-web ตอน publish
 * @related {@link ../server/write-seo-article.helper.ts}, {@link ../server/publish-seo-article.action.ts}
 * @invariant เนื้อหา HTML string (p/ul/ol เท่านั้น)
 */
export interface SeoArticleSection {
  heading: string;
  html: string;
  image?: { url: string; alt: string };
}

export interface SeoArticleFaq {
  question: string;
  answer: string;
}

export type SeoArticleCategory = "productGuide" | "buyingGuide" | "careTips" | "services";

export interface SeoArticleContent {
  coverImage?: string;
  category: SeoArticleCategory;
  sections: SeoArticleSection[];
  faq: SeoArticleFaq[];
}

/**
 * หัวข้อที่ AI สกัดจากแชท — เก็บใน SeoArticle.sourceTopics (ไม่มีข้อความแชทดิบ)
 * @why primary keyword ที่บทความต้องติด (จาก keyword pool ของ Google Ads ถ้า match)
 */
export interface SeoSourceTopic {
  topic: string;
  count: number;
  keywords: string[];
  targetKeyword?: string;
}

/** ไฟล์ JSON ฉบับเต็มที่ push ไป hurry-web (content/blog/<slug>.json) */
export interface HurryWebBlogFile extends SeoArticleContent {
  slug: string;
  title: string;
  metaDescription: string;
  keywords: string[];
  publishedAt: string;
}
