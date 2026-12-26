import { seoArticleBlockContentSchema } from "../constant/seo-article-block-schema";
import type { SeoArticleBlockContent } from "../type/seo-article-block.type";
import { convertLegacyArticle } from "./convert-legacy-article.helper";
import { isBlockArticleContent, isLegacyArticleContent } from "./is-legacy-article-content.helper";

export type NormalizeArticleContentResult =
  { success: true; content: SeoArticleBlockContent } | { success: false; detail: string };

/** Converts legacy v1 content to blocks and validates v2 content against the block schema. */
export function normalizeArticleContent(raw: unknown): NormalizeArticleContentResult {
  if (isLegacyArticleContent(raw)) return { success: true, content: convertLegacyArticle(raw).content };
  if (!isBlockArticleContent(raw)) return { success: false, detail: "โครงเนื้อหาอ่านไม่ได้" };
  const parsed = seoArticleBlockContentSchema.safeParse(raw);
  if (parsed.success) return { success: true, content: parsed.data };
  const issue = parsed.error.issues[0];
  return {
    success: false,
    detail: issue ? `${issue.path.join(".")}: ${issue.message}` : "โครงเนื้อหาไม่ตรงสเปก",
  };
}
