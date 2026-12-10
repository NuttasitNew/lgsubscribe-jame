import "server-only";

import type { SeoArticle } from "@prisma/client";

import { isAllowedArticleLink, isCompetingLgDealerUrl } from "../../seo/keyword-research/helper/source-policy.helper";
import { detectAiToneSignals } from "../../seo/seo-article/server/detect-ai-tone-signals.helper";
import { buildPublicBlogArticle, normalizeArticleContent } from "../../seo/seo-article/server/public-blog-article.helper";
import type { SeoArticleBlock } from "../../seo/seo-article/type/seo-article-block.type";
import { isBareHostTitle, readArticleSources } from "../helper/article-sources.helper";

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** every external link in the article body (runs, list items, table cells) */
function collectLinks(blocks: SeoArticleBlock[]): string[] {
  const links: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      if (key === "link" && typeof value === "string") links.push(value);
      else walk(value);
    }
  };
  walk(blocks);
  return links;
}

export type ArticleQuality = {
  publishable: boolean;
  publishProblem: string | null;
  blocks: number;
  paragraphRatio: number | null;
  sources: { title: string; url: string | null; host: string | null }[];
  notes: string[];
};

/**
 * Review notes an agent (or a person) can act on before publishing: page validation, sources, links, AI tone.
 * @invariant read-only — never changes the article
 */
export function reviewArticle(
  article: Pick<
    SeoArticle,
    | "slug"
    | "title"
    | "metaDescription"
    | "keywords"
    | "titleEn"
    | "metaDescriptionEn"
    | "keywordsEn"
    | "contentJson"
    | "contentJsonEn"
    | "publishedAt"
    | "contentUpdatedAt"
    | "targetKeyword"
  >,
): ArticleQuality {
  const notes: string[] = [];
  const page = buildPublicBlogArticle(article);
  const normalized = normalizeArticleContent(article.contentJson);
  const blocks = normalized.success ? normalized.content.blocks : [];

  const content = blocks.filter((block) => block.type !== "heading" && block.type !== "divider" && block.type !== "image");
  const paragraphRatio = content.length ? Math.round((content.filter((b) => b.type === "paragraph").length / content.length) * 100) / 100 : null;

  const sources = readArticleSources(blocks).map((source) => ({ ...source, host: source.url ? hostOf(source.url) : null }));
  if (sources.length === 0) notes.push("ไม่มีหัวข้อแหล่งอ้างอิง");
  const bare = sources.filter((source) => isBareHostTitle(source.title, source.url));
  if (bare.length) notes.push(`แหล่งอ้างอิง ${bare.length} รายการมีชื่อเป็นแค่ชื่อโดเมน (เช่น "${bare[0].title}") ให้ตั้งชื่อที่บอกว่าหน้านั้นยืนยันข้อมูลอะไร`);
  const hosts = new Set(sources.map((source) => source.host).filter(Boolean));
  if (sources.length >= 2 && hosts.size === 1) notes.push(`แหล่งอ้างอิงทุกรายการมาจากเว็บเดียว (${[...hosts][0]})`);

  const links = collectLinks(blocks);
  const competitor = links.filter((link) => isCompetingLgDealerUrl(link));
  if (competitor.length) notes.push(`มีลิงก์ไปตัวแทน LG เจ้าอื่น: ${[...new Set(competitor.map(hostOf))].join(", ")}`);
  const disallowed = links.filter((link) => !isAllowedArticleLink(link) && !isCompetingLgDealerUrl(link));
  if (disallowed.length) notes.push(`มีลิงก์ออกนอกนโยบาย: ${[...new Set(disallowed.map(hostOf))].join(", ")}`);

  if (article.targetKeyword) {
    const keyword = article.targetKeyword.toLowerCase();
    if (!article.title.toLowerCase().includes(keyword)) notes.push(`ชื่อบทความไม่มีคำหลัก "${article.targetKeyword}"`);
    if (!article.metaDescription.toLowerCase().includes(keyword)) notes.push(`meta description ไม่มีคำหลัก "${article.targetKeyword}"`);
  }
  if (article.metaDescription.length < 70) notes.push(`meta description สั้น (${article.metaDescription.length} ตัวอักษร)`);
  notes.push(...detectAiToneSignals(blocks));

  return {
    publishable: page.success,
    publishProblem: page.success ? null : page.detail,
    blocks: blocks.length,
    paragraphRatio,
    sources,
    notes,
  };
}
