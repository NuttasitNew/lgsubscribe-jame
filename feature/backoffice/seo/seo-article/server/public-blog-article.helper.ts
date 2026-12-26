import "server-only";

import { revalidatePath } from "next/cache";
import { SeoArticleStatus, type SeoArticle } from "@prisma/client";

import prisma from "@/lib/seo/prisma";
import { seoArticleBlockContentSchema } from "../constant/seo-article-block-schema";
import { normalizeArticleContent } from "../helper/normalize-article-content.helper";
import type { SeoArticleBlockContent } from "../type/seo-article-block.type";
import { buildHurryWebBlogFile, type BuildHurryWebBlogFileResult } from "./build-hurry-web-blog-file.helper";
import { renderBlocksToSections } from "./render-blocks-to-sections.helper";

/**
 * lg-jame serves published articles straight from the database (hmp-frontend pushed a JSON
 * file to another repo instead). The public /blog page and the publish action both go through
 * buildPublicBlogArticle, so an article that passes publish validation renders the same way.
 */

const bangkokDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(date);

type PublicArticleSource = Pick<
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
>;

/** Builds the validated page payload (sections HTML is escaped by renderBlocksToSections). */
export function buildPublicBlogArticle(article: PublicArticleSource, now = new Date()): BuildHurryWebBlogFileResult {
  const normalized = normalizeArticleContent(article.contentJson);
  if (!normalized.success) return { success: false, detail: normalized.detail };

  let contentEn: SeoArticleBlockContent | null = null;
  if (article.contentJsonEn) {
    const parsedEn = seoArticleBlockContentSchema.safeParse(article.contentJsonEn);
    if (parsedEn.success) contentEn = parsedEn.data;
  }

  const rendered = renderBlocksToSections(normalized.content.blocks);
  return buildHurryWebBlogFile({
    article,
    content: normalized.content,
    sections: rendered.sections,
    contentEn,
    existingPublishedAt: bangkokDate(article.publishedAt ?? now),
    today: bangkokDate(article.contentUpdatedAt ?? now),
  });
}

const publicSelect = {
  slug: true,
  title: true,
  metaDescription: true,
  keywords: true,
  titleEn: true,
  metaDescriptionEn: true,
  keywordsEn: true,
  contentJson: true,
  contentJsonEn: true,
  publishedAt: true,
  contentUpdatedAt: true,
} as const;

export async function findPublishedBlogArticle(slug: string) {
  const article = await prisma.seoArticle.findFirst({
    where: { slug, status: SeoArticleStatus.PUBLISHED, deletedAt: null },
    select: publicSelect,
  });
  if (!article) return null;
  const built = buildPublicBlogArticle(article);
  return built.success ? built.data : null;
}

export async function listPublishedBlogArticles() {
  const articles = await prisma.seoArticle.findMany({
    where: { status: SeoArticleStatus.PUBLISHED, deletedAt: null },
    orderBy: { publishedAt: "desc" },
    select: publicSelect,
  });
  return articles.flatMap((article) => {
    const built = buildPublicBlogArticle(article);
    return built.success ? [built.data] : [];
  });
}

/**
 * Article list for pages cached until the next publish (`revalidate = false`).
 * At runtime a database error is rethrown so Next keeps serving the last good page instead of
 * caching an empty list forever; only during `next build` (no prior page exists) it falls back to [].
 */
export async function listPublishedBlogArticlesForCachedPage(label: string) {
  try {
    return await listPublishedBlogArticles();
  } catch (error) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error;
    console.error(`${label}: blog articles unavailable during build`, error instanceof Error ? error.message : error);
    return [];
  }
}

/**
 * Refreshes the cached public pages after publish / edit / delete.
 * @invariant /sitemap.xml must be revalidated with type "layout": under `trailingSlash: true` Next tags it
 * "/sitemap.xml/" while revalidatePath strips the trailing slash, so the plain path never matches and Google keeps the old list.
 */
export function revalidateBlog(slug?: string) {
  revalidatePath("/blog/");
  if (slug) revalidatePath(`/blog/${slug}/`);
  revalidatePath("/sitemap.xml", "layout");
}
