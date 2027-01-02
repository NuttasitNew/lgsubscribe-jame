import "server-only";

import { Prisma, SeoArticleOrigin, SeoArticleStatus, SeoKeywordStatus, type SeoArticle } from "@prisma/client";
import { z } from "zod";

import type { BackofficeIdentity } from "@/lib/backoffice/permissions";
import { siteConfig } from "@/lib/site";
import prisma from "@/lib/seo/prisma";
import { buildSerpBriefMessage } from "../../seo/keyword-research/server/analyze-serp.helper";
import { buildSiteContext, describeSiteForPrompt } from "../../seo/keyword-research/server/build-site-context.helper";
import {
  isAllowedArticleLink,
  isCompetingLgDealerUrl,
  stripDisallowedLinks,
} from "../../seo/keyword-research/helper/source-policy.helper";
import type { CompareDataset, SerpBrief } from "../../seo/keyword-research/type/seo-keyword.type";
import {
  seoArticleBlockContentSchema,
  seoArticleBlockSchema,
  seoArticleCategorySchema,
  seoArticleFaqSchema,
} from "../../seo/seo-article/constant/seo-article-block-schema";
import { createBlockId } from "../../seo/seo-article/helper/create-block-id.helper";
import { markUsedArticleImages } from "../../seo/seo-article/server/mark-used-article-images.helper";
import {
  buildPublicBlogArticle,
  normalizeArticleContent,
  revalidateBlog,
} from "../../seo/seo-article/server/public-blog-article.helper";
import { resolveSeoArticleSlug } from "../../seo/seo-article/server/resolve-seo-article-slug.helper";
import { SEO_ARTICLE_WRITING_RULES } from "../../seo/seo-article/server/write-seo-article.helper";
import {
  SEO_ARTICLE_BLOCK_VERSION,
  type SeoArticleBlock,
  type SeoArticleBlockContent,
} from "../../seo/seo-article/type/seo-article-block.type";
import { blocksToMarkdown, markdownToBlocks } from "../helper/article-markdown.helper";
import { findSourcesSection, isBareHostTitle, replaceArticleSources } from "../helper/article-sources.helper";
import { reviewArticle } from "./seo-article-quality";

export type McpToolContext = { user: BackofficeIdentity };

/** thrown inside a tool to return a readable error (isError) instead of a JSON-RPC failure */
export class ToolError extends Error {}

export type McpTool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodType;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  run: (input: never, ctx: McpToolContext) => Promise<unknown>;
};

const tool = <S extends z.ZodType>(definition: {
  name: string;
  title: string;
  description: string;
  input: S;
  annotations?: McpTool["annotations"];
  run: (input: z.output<S>, ctx: McpToolContext) => Promise<unknown>;
}): McpTool => definition as unknown as McpTool;

const bangkokDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(date);
const articleUrl = (slug: string) => `${siteConfig.url}/blog/${slug}/`;
const actorLabel = (user: BackofficeIdentity) => `${user.displayName} (MCP)`;

const idInput = z.number().int().positive().describe("seoArticleId");
const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug must be lowercase English kebab-case")
  .max(120);
const sourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .describe('what this page confirms, e.g. "LG Subscribe: ค่าบริการรายเดือน, ระยะสัญญา (lg.com)" — never just the host name'),
  url: z.string().url().startsWith("https://"),
});
const contentInput = {
  markdown: z
    .string()
    .max(100_000)
    .optional()
    .describe(
      "article body as markdown: ## / ### headings, paragraphs, - or 1. lists, > quote, > [!TIP] / > [!WARNING] / > [!NOTE] callouts, | tables |, ---, ![alt](url \"caption\"), **bold**, *italic*, [text](url). No # h1 (the title is the h1). Give markdown or blocks, not both.",
    ),
  blocks: z.array(seoArticleBlockSchema).optional().describe("advanced: raw article blocks instead of markdown"),
};

type ArticleRow = SeoArticle;

async function loadArticle(ref: { id?: number; slug?: string }): Promise<ArticleRow> {
  if (!ref.id && !ref.slug) throw new ToolError("give id or slug");
  const article = await prisma.seoArticle.findFirst({
    where: { deletedAt: null, ...(ref.id ? { seoArticleId: ref.id } : { slug: ref.slug }) },
  });
  if (!article) throw new ToolError("article not found (or deleted)");
  return article;
}

function readContent(article: ArticleRow): SeoArticleBlockContent {
  const normalized = normalizeArticleContent(article.contentJson);
  if (!normalized.success) throw new ToolError(`stored content is unreadable: ${normalized.detail}`);
  return normalized.content;
}

/** markdown or blocks → validated blocks; links outside the source policy are unlinked (text kept) and reported */
function buildBlocks(input: { markdown?: string; blocks?: SeoArticleBlock[] }, warnings: string[]): SeoArticleBlock[] | undefined {
  if (input.markdown !== undefined && input.blocks !== undefined) throw new ToolError("give markdown or blocks, not both");
  const raw =
    input.markdown !== undefined
      ? markdownToBlocks(input.markdown, createBlockId)
      : input.blocks?.map((block) => ({ ...block, id: block.id || createBlockId() }));
  if (!raw) return undefined;
  if (raw.length === 0) throw new ToolError("the article body is empty");
  if (raw.some((block) => block.type === "heading" && !block.runs.some((run) => run.text.trim())))
    throw new ToolError("a heading is empty");
  const { value, removedHosts } = stripDisallowedLinks(raw);
  if (removedHosts.length)
    warnings.push(
      `removed links to sites outside the source policy (text kept): ${removedHosts.join(", ")}. Allowed links: this site, lg.com, government/academic/non-profit (.go.th .ac.th .or.th, egat/pea/mea).`,
    );
  return value;
}

function validateContent(content: SeoArticleBlockContent): SeoArticleBlockContent {
  const parsed = seoArticleBlockContentSchema.safeParse(content);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ToolError(`content is invalid: ${issue ? `${issue.path.join(".")}: ${issue.message}` : "unknown"}`);
  }
  return parsed.data as SeoArticleBlockContent;
}

function summary(article: ArticleRow) {
  return {
    id: article.seoArticleId,
    status: article.status,
    title: article.title,
    slug: article.slug,
    targetKeyword: article.targetKeyword,
    origin: article.origin,
    createdAt: article.createdAt.toISOString(),
    updatedAt: article.updatedAt.toISOString(),
    publishedAt: article.publishedAt?.toISOString() ?? null,
    url: article.status === SeoArticleStatus.PUBLISHED ? articleUrl(article.slug) : null,
    unsavedEditorDraft: article.draftJson != null,
  };
}

/**
 * Writes new content/meta with the same rules as the back office save action.
 * @invariant DRAFT or PUBLISHED only; a PUBLISHED article changes on the live site at once, so the caller must pass allowLiveEdit
 * @invariant a PUBLISHED slug never changes (Google already indexed the URL)
 * @invariant optimistic concurrency on updatedAt; an unsaved editor draft (someone typing in the back office) blocks the write
 *   unless discardEditorDraft is set
 */
async function writeArticle(
  article: ArticleRow,
  data: {
    expectedUpdatedAt?: string;
    allowLiveEdit?: boolean;
    discardEditorDraft?: boolean;
    meta?: Partial<Pick<ArticleRow, "title" | "slug" | "metaDescription" | "keywords" | "targetKeyword">>;
    content?: SeoArticleBlockContent;
  },
) {
  if (article.status !== SeoArticleStatus.DRAFT && article.status !== SeoArticleStatus.PUBLISHED)
    throw new ToolError(`only DRAFT or PUBLISHED articles can be edited (this one is ${article.status})`);
  if (article.status === SeoArticleStatus.PUBLISHED && !data.allowLiveEdit)
    throw new ToolError("this article is live: the change shows on the website immediately. Pass allowLiveEdit: true to edit it.");
  if (article.status === SeoArticleStatus.PUBLISHED && data.meta?.slug && data.meta.slug !== article.slug)
    throw new ToolError("a published article's slug cannot change (Google already indexed the URL)");
  if (article.draftJson != null && !data.discardEditorDraft)
    throw new ToolError(
      "someone has unsaved edits open in the back office editor for this article. Ask before overwriting, then pass discardEditorDraft: true.",
    );
  const expected = data.expectedUpdatedAt ? new Date(data.expectedUpdatedAt) : article.updatedAt;
  if (Number.isNaN(expected.getTime())) throw new ToolError("expectedUpdatedAt is not a date");

  try {
    const updated = await prisma.seoArticle.updateMany({
      where: { seoArticleId: article.seoArticleId, updatedAt: expected, deletedAt: null },
      data: {
        ...data.meta,
        ...(data.content
          ? { contentJson: data.content as unknown as object, contentUpdatedAt: new Date() }
          : {}),
        draftJson: Prisma.DbNull,
        draftSavedAt: null,
        draftSavedBy: null,
      },
    });
    if (updated.count === 0) throw new ToolError("the article changed since you read it — call get_article again");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw new ToolError("that slug is already used by another article");
    throw error;
  }
  if (data.content) await markUsedArticleImages(data.content).catch(() => undefined);
  const saved = await prisma.seoArticle.findUniqueOrThrow({ where: { seoArticleId: article.seoArticleId } });
  if (saved.status === SeoArticleStatus.PUBLISHED) revalidateBlog(saved.slug);
  return saved;
}

const listArticles = tool({
  name: "list_articles",
  title: "List articles",
  description:
    "List SEO blog articles (newest first) with review notes. status: DRAFT (written, not on the website), PUBLISHED (live at /blog/<slug>/), REJECTED, APPROVED (legacy). Deleted articles are never listed.",
  input: z.object({
    status: z.enum(["DRAFT", "PUBLISHED", "REJECTED", "APPROVED", "ALL"]).default("ALL"),
    search: z.string().trim().max(100).optional().describe("matches title, slug or target keyword"),
    limit: z.number().int().min(1).max(100).default(30),
    offset: z.number().int().min(0).default(0),
    withReview: z.boolean().default(true).describe("include publish check and review notes per article"),
  }),
  annotations: { readOnlyHint: true },
  run: async (input) => {
    const where: Prisma.SeoArticleWhereInput = {
      deletedAt: null,
      ...(input.status !== "ALL" ? { status: input.status } : {}),
      ...(input.search
        ? {
            OR: [
              { title: { contains: input.search, mode: "insensitive" } },
              { slug: { contains: input.search.toLowerCase() } },
              { targetKeyword: { contains: input.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [rows, total, counts] = await Promise.all([
      prisma.seoArticle.findMany({ where, orderBy: { createdAt: "desc" }, take: input.limit, skip: input.offset }),
      prisma.seoArticle.count({ where }),
      prisma.seoArticle.groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } }),
    ]);
    return {
      total,
      countsByStatus: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
      articles: rows.map((row) => {
        if (!input.withReview) return summary(row);
        const review = reviewArticle(row);
        return {
          ...summary(row),
          publishable: review.publishable,
          publishProblem: review.publishProblem,
          sourceCount: review.sources.length,
          notes: review.notes,
        };
      }),
    };
  },
});

const getArticle = tool({
  name: "get_article",
  title: "Read an article",
  description:
    "Read one article: meta, body as markdown (or raw blocks), FAQ, sources and review notes. Keep updatedAt to pass as expectedUpdatedAt when you edit.",
  input: z.object({
    id: idInput.optional(),
    slug: z.string().max(120).optional(),
    format: z.enum(["markdown", "blocks"]).default("markdown"),
  }),
  annotations: { readOnlyHint: true },
  run: async (input) => {
    const article = await loadArticle(input);
    const content = readContent(article);
    const review = reviewArticle(article);
    return {
      ...summary(article),
      metaDescription: article.metaDescription,
      keywords: article.keywords,
      category: content.category,
      coverImage: content.coverImage ?? null,
      coverImageAlt: content.coverImageAlt ?? null,
      hasEnglishVersion: Boolean(article.titleEn && article.contentJsonEn),
      ...(input.format === "markdown" ? { markdown: blocksToMarkdown(content.blocks) } : { blocks: content.blocks }),
      faq: content.faq,
      review,
      rejectedReason: article.rejectedReason,
    };
  },
});

const MCP_WRITING_NOTES = `
---
วิธีส่งบทความผ่าน MCP (ใช้แทนข้อ "โครงเนื้อหาเป็นบล็อก" ข้างบนได้):
- ส่งเนื้อหาเป็น markdown ใน create_article / update_article: ## หัวข้อหลัก, ### หัวข้อซ้อน, ย่อหน้า, - รายการ, 1. ขั้นตอน,
  > [!TIP] / > [!WARNING] / > [!NOTE] สำหรับ callout, | ตาราง |, **ตัวหนา**, [ข้อความ](ลิงก์) — ห้ามใช้ # (h1 คือชื่อบทความ)
- FAQ ส่งแยกใน field faq (คำตอบเป็นข้อความล้วน) ไม่ต้องเขียนเป็นหัวข้อในเนื้อหา
- แหล่งอ้างอิง: ส่งผ่าน field sources หรือ set_sources ทุกรายการต้องมีชื่อที่บอกว่าหน้านั้นยืนยันข้อมูลอะไร
  เช่น "LG Subscribe: ค่าบริการรายเดือนเครื่องกรองน้ำ (lg.com)" หรือ "กฟผ.: อัตราค่าไฟฟ้าบ้านอยู่อาศัย (egat.co.th)"
  ห้ามตั้งชื่อเป็นแค่ชื่อโดเมน และควรมีอย่างน้อย 1 แหล่งที่ไม่ใช่ lg.com เมื่อบทความมีข้อเท็จจริงทั่วไป
  เปิดอ่านหน้าจริงก่อนอ้างทุกครั้ง ห้ามใส่ URL ที่ไม่ได้เปิดอ่าน
- ลิงก์ภายในใช้ path ของเว็บนี้ เช่น /products/<slug>/ จาก get_site_context
- บทความใหม่เป็นร่าง (DRAFT) เสมอ ตรวจด้วย get_article (ดู review.notes และ review.publishable) ก่อนเรียก publish_article
- บทความที่เผยแพร่แล้ว แก้แล้วขึ้นเว็บทันที ต้องส่ง allowLiveEdit: true`;

const getWritingGuide = tool({
  name: "get_writing_guide",
  title: "Writing guide",
  description:
    "The site's article writing rules (tone, facts, pricing, links, competitors) plus how to send markdown and sources through this server. Read it before writing.",
  input: z.object({}),
  annotations: { readOnlyHint: true },
  run: async () => {
    const { categories } = buildSiteContext();
    return {
      today: bangkokDate(),
      site: describeSiteForPrompt(categories),
      rules: SEO_ARTICLE_WRITING_RULES + MCP_WRITING_NOTES,
    };
  },
});

const getSiteContext = tool({
  name: "get_site_context",
  title: "Products and prices",
  description:
    "Catalog products sold on the site with starting monthly price (THB), contract months, internal page path and lg.com page. The only prices an article may quote.",
  input: z.object({ category: z.string().max(100).optional().describe("filter by category name (substring)") }),
  annotations: { readOnlyHint: true },
  run: async (input) => {
    const { categories, products } = buildSiteContext();
    const filter = input.category?.toLowerCase();
    return {
      categories,
      products: products
        .filter((product) => !filter || product.category.toLowerCase().includes(filter))
        .map((product) => ({
          slug: product.slug,
          name: product.name,
          model: product.model,
          category: product.category,
          monthlyPrice: product.monthlyPrice,
          contractMonths: product.contractMonths,
          path: `/products/${product.slug}/`,
          officialUrl: product.officialUrl,
        })),
    };
  },
});

const listKeywords = tool({
  name: "list_keywords",
  title: "Keyword queue",
  description:
    "Researched search keywords, highest priority first. unwrittenOnly lists keywords that no article plays yet — the queue for the daily writing run.",
  input: z.object({
    unwrittenOnly: z.boolean().default(true),
    includeDismissed: z.boolean().default(false),
    limit: z.number().int().min(1).max(100).default(20),
  }),
  annotations: { readOnlyHint: true },
  run: async (input) => {
    const keywords = await prisma.seoKeyword.findMany({
      where: {
        ...(input.unwrittenOnly ? { seoArticleId: null } : {}),
        ...(input.includeDismissed ? {} : { status: { not: SeoKeywordStatus.DISMISSED } }),
      },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
      take: input.limit,
    });
    return keywords.map((keyword) => ({
      seoKeywordId: keyword.seoKeywordId,
      keyword: keyword.keyword,
      intent: keyword.intent,
      persona: keyword.persona,
      articleType: keyword.articleType,
      priority: keyword.priority,
      status: keyword.status,
      rationale: keyword.rationale,
      seoArticleId: keyword.seoArticleId,
      hasResearch: keyword.serpBrief != null,
      researchedAt: keyword.serpAnalyzedAt?.toISOString() ?? null,
    }));
  },
});

const getKeywordBrief = tool({
  name: "get_keyword_brief",
  title: "Keyword research brief",
  description:
    "Stored research for one keyword: search intent, top-ranking pages, gaps, verified facts with URLs, suggested outline, questions, and (for comparison keywords) the verified comparison table with its sources. May be empty or old — check researchedAt.",
  input: z.object({ seoKeywordId: z.number().int().positive() }),
  annotations: { readOnlyHint: true },
  run: async (input) => {
    const keyword = await prisma.seoKeyword.findUnique({ where: { seoKeywordId: input.seoKeywordId } });
    if (!keyword) throw new ToolError("keyword not found");
    const stored = keyword.serpBrief as unknown as SerpBrief | CompareDataset | null;
    const serp = stored?.kind === "compare" ? stored.serp : stored?.kind === "serp" ? stored : undefined;
    return {
      keyword: keyword.keyword,
      intent: keyword.intent,
      persona: keyword.persona,
      articleType: keyword.articleType,
      researchedAt: keyword.serpAnalyzedAt?.toISOString() ?? null,
      brief: serp ? buildSerpBriefMessage(serp) : null,
      comparison:
        stored?.kind === "compare"
          ? { brands: stored.brands, rows: stored.rows, verdicts: stored.verdicts, sources: stored.sources, asOf: stored.asOf }
          : null,
    };
  },
});

/** one source list → deduped, competitors refused */
function cleanSources(sources: { title: string; url: string }[], warnings: string[]) {
  const seen = new Set<string>();
  const result: { title: string; url: string }[] = [];
  for (const source of sources) {
    if (isCompetingLgDealerUrl(source.url))
      throw new ToolError(`${source.url} is another LG Subscribe dealer (a competitor) and cannot be a source`);
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    if (isBareHostTitle(source.title, source.url))
      throw new ToolError(`source title "${source.title}" is only a host name — say what the page confirms`);
    if (!isAllowedArticleLink(source.url))
      warnings.push(`${new URL(source.url).hostname} is listed as plain text (no link): only this site, lg.com and government/academic sites are linked`);
    result.push(source);
  }
  return result;
}

const createArticle = tool({
  name: "create_article",
  title: "Create a draft article",
  description:
    "Create a new DRAFT article (not on the website until publish_article). Read get_writing_guide first. Returns the id, the review notes and whether it would pass the publish check.",
  input: z.object({
    title: z.string().trim().min(1).max(200),
    slug: slugSchema.describe("English kebab-case URL part, e.g. lg-water-purifier-rental-guide; -2, -3 is added if taken"),
    metaDescription: z.string().trim().min(1).max(320),
    keywords: z.array(z.string().trim().min(1)).min(1).max(20),
    targetKeyword: z.string().trim().min(1).max(200).optional(),
    category: seoArticleCategorySchema,
    ...contentInput,
    faq: z.array(seoArticleFaqSchema).max(12).default([]),
    sources: z.array(sourceSchema).max(20).default([]).describe("added as the แหล่งอ้างอิง section"),
    coverImage: z.string().url().optional(),
    coverImageAlt: z.string().max(200).optional(),
    seoKeywordId: z.number().int().positive().optional().describe("keyword from list_keywords this article plays"),
    brief: z.string().max(2000).optional().describe("short note on why/how it was written (kept for reviewers)"),
  }),
  run: async (input, ctx) => {
    const warnings: string[] = [];
    const body = buildBlocks(input, warnings);
    if (!body) throw new ToolError("give markdown or blocks");
    const sources = cleanSources(input.sources, warnings);
    const blocks = replaceArticleSources(body, sources, isAllowedArticleLink, createBlockId);
    const content = validateContent({
      version: SEO_ARTICLE_BLOCK_VERSION,
      ...(input.coverImage ? { coverImage: input.coverImage, coverImageAlt: input.coverImageAlt ?? input.title } : {}),
      category: input.category,
      blocks,
      faq: input.faq,
    });

    const keyword = input.seoKeywordId
      ? await prisma.seoKeyword.findUnique({ where: { seoKeywordId: input.seoKeywordId } })
      : null;
    if (input.seoKeywordId && !keyword) throw new ToolError("seoKeywordId not found");
    if (keyword?.seoArticleId) warnings.push(`keyword "${keyword.keyword}" already has article ${keyword.seoArticleId}; not re-linked`);

    const slug = await resolveSeoArticleSlug({
      baseSlug: input.slug,
      isTaken: async (candidate) =>
        Boolean(await prisma.seoArticle.findUnique({ where: { slug: candidate }, select: { seoArticleId: true } })),
    });
    const targetKeyword = input.targetKeyword ?? keyword?.keyword ?? input.keywords[0];
    const created = await prisma.seoArticle.create({
      data: {
        status: SeoArticleStatus.DRAFT,
        origin: SeoArticleOrigin.MCP,
        slug,
        title: input.title,
        metaDescription: input.metaDescription,
        keywords: input.keywords,
        targetKeyword,
        contentJson: content as unknown as object,
        sourceDate: bangkokDate(),
        sourceTopics: [{ topic: input.title, count: 1, keywords: input.keywords, targetKeyword }] as unknown as object,
        aiModel: "MCP agent",
        promptBrief: `[MCP โดย ${ctx.user.displayName}] ${input.brief ?? ""}`.trim(),
      },
    });
    if (keyword && !keyword.seoArticleId)
      await prisma.seoKeyword.update({
        where: { seoKeywordId: keyword.seoKeywordId },
        data: { seoArticleId: created.seoArticleId, status: SeoKeywordStatus.TRACKING },
      });
    await markUsedArticleImages(content).catch(() => undefined);
    console.info(`[SEO-MCP] ${ctx.user.username} created draft ${created.seoArticleId} ${slug}`);
    return { ...summary(created), warnings, review: reviewArticle(created) };
  },
});

const updateArticle = tool({
  name: "update_article",
  title: "Edit an article",
  description:
    "Edit a DRAFT or PUBLISHED article. Only the fields you send change; markdown/blocks replace the whole body (the sources section is kept unless your markdown has its own). A PUBLISHED article changes on the website at once and needs allowLiveEdit: true; its slug cannot change.",
  input: z.object({
    id: idInput,
    expectedUpdatedAt: z.string().optional().describe("updatedAt from get_article; the edit fails if someone changed it since"),
    title: z.string().trim().min(1).max(200).optional(),
    slug: slugSchema.optional(),
    metaDescription: z.string().trim().min(1).max(320).optional(),
    keywords: z.array(z.string().trim().min(1)).min(1).max(20).optional(),
    targetKeyword: z.string().trim().min(1).max(200).nullable().optional(),
    category: seoArticleCategorySchema.optional(),
    ...contentInput,
    faq: z.array(seoArticleFaqSchema).max(12).optional(),
    coverImage: z.string().url().nullable().optional(),
    coverImageAlt: z.string().max(200).optional(),
    allowLiveEdit: z.boolean().default(false),
    discardEditorDraft: z.boolean().default(false),
  }),
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    const current = readContent(article);
    const warnings: string[] = [];
    const body = buildBlocks(input, warnings);
    let blocks = current.blocks;
    if (body) {
      const hasOwnSources = findSourcesSection(body) !== null;
      const kept = findSourcesSection(current.blocks);
      blocks =
        hasOwnSources || !kept
          ? body
          : (() => {
              const section = current.blocks.slice(kept.start, kept.end);
              const h2 = body.map((block, index) => (block.type === "heading" && block.level === 2 ? index : -1)).filter((i) => i >= 0);
              const at = h2.length >= 2 ? h2[h2.length - 1] : body.length;
              return [...body.slice(0, at), ...section, ...body.slice(at)];
            })();
    }
    const contentChanged =
      body !== undefined || input.faq !== undefined || input.category !== undefined || input.coverImage !== undefined || input.coverImageAlt !== undefined;
    const coverImage = input.coverImage === undefined ? current.coverImage : input.coverImage ?? undefined;
    const content = contentChanged
      ? validateContent({
          version: SEO_ARTICLE_BLOCK_VERSION,
          ...(coverImage ? { coverImage, coverImageAlt: input.coverImageAlt ?? current.coverImageAlt ?? article.title } : {}),
          category: input.category ?? current.category,
          blocks,
          faq: input.faq ?? current.faq,
        })
      : undefined;
    const meta = Object.fromEntries(
      Object.entries({
        title: input.title,
        slug: input.slug,
        metaDescription: input.metaDescription,
        keywords: input.keywords,
        targetKeyword: input.targetKeyword,
      }).filter(([, value]) => value !== undefined),
    );
    if (!content && Object.keys(meta).length === 0) throw new ToolError("nothing to change");
    const saved = await writeArticle(article, { ...input, meta, content });
    console.info(`[SEO-MCP] ${ctx.user.username} updated ${saved.seoArticleId} (${saved.status})`);
    return { ...summary(saved), warnings, review: reviewArticle(saved) };
  },
});

const setSources = tool({
  name: "set_sources",
  title: "Set sources",
  description:
    "Replace the article's แหล่งอ้างอิง (sources) section. Each source needs a title that says what the page confirms (not just the host) and an https URL you actually opened. Links stay only for this site, lg.com and government/academic/non-profit sites; other brands are listed as plain text; other LG Subscribe dealers are refused. An empty list removes the section.",
  input: z.object({
    id: idInput,
    sources: z.array(sourceSchema).max(20),
    expectedUpdatedAt: z.string().optional(),
    allowLiveEdit: z.boolean().default(false),
    discardEditorDraft: z.boolean().default(false),
  }),
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    const current = readContent(article);
    const warnings: string[] = [];
    const sources = cleanSources(input.sources, warnings);
    const content = validateContent({
      ...current,
      blocks: replaceArticleSources(current.blocks, sources, isAllowedArticleLink, createBlockId),
    });
    const saved = await writeArticle(article, { ...input, content });
    console.info(`[SEO-MCP] ${ctx.user.username} set ${sources.length} sources on ${saved.seoArticleId}`);
    return { ...summary(saved), warnings, sources: reviewArticle(saved).sources };
  },
});

const publishArticle = tool({
  name: "publish_article",
  title: "Publish an article",
  description:
    "Put a DRAFT article on the public website at /blog/<slug>/ (or refresh a PUBLISHED one). Runs the same page check as the back office; the first publish date never moves. This is public: review the article first.",
  input: z.object({ id: idInput }),
  annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: true },
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    if (article.status !== SeoArticleStatus.DRAFT && article.status !== SeoArticleStatus.PUBLISHED)
      throw new ToolError(`only DRAFT or PUBLISHED articles can be published (this one is ${article.status})`);
    if (article.draftJson != null)
      throw new ToolError("someone has unsaved edits open in the back office editor for this article; publish after they save or discard");
    const publishedAt = article.publishedAt ?? new Date();
    const check = buildPublicBlogArticle({ ...article, publishedAt });
    if (!check.success) throw new ToolError(`the page check failed, not published: ${check.detail}`);
    const saved = await prisma.seoArticle.update({
      where: { seoArticleId: article.seoArticleId },
      data: { status: SeoArticleStatus.PUBLISHED, publishedAt, approvedBy: actorLabel(ctx.user) },
    });
    revalidateBlog(saved.slug);
    console.info(`[SEO-MCP] ${ctx.user.username} published ${saved.seoArticleId} ${saved.slug}`);
    return { ...summary(saved), republished: article.status === SeoArticleStatus.PUBLISHED };
  },
});

const unpublishArticle = tool({
  name: "unpublish_article",
  title: "Unpublish an article",
  description:
    "Take a PUBLISHED article off the website (back to DRAFT). The URL returns 404 until it is published again; the first publish date is kept.",
  input: z.object({ id: idInput }),
  annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: true },
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    if (article.status !== SeoArticleStatus.PUBLISHED) throw new ToolError(`the article is not published (${article.status})`);
    const saved = await prisma.seoArticle.update({
      where: { seoArticleId: article.seoArticleId },
      data: { status: SeoArticleStatus.DRAFT },
    });
    revalidateBlog(saved.slug);
    console.info(`[SEO-MCP] ${ctx.user.username} unpublished ${saved.seoArticleId} ${saved.slug}`);
    return summary(saved);
  },
});

const rejectArticle = tool({
  name: "reject_article",
  title: "Reject a draft",
  description: "Mark a DRAFT as REJECTED with a reason (kept for reviewers). Rejected articles cannot be edited or published.",
  input: z.object({ id: idInput, reason: z.string().trim().min(3).max(500) }),
  annotations: { destructiveHint: true, idempotentHint: true },
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    if (article.status !== SeoArticleStatus.DRAFT) throw new ToolError(`only DRAFT articles can be rejected (${article.status})`);
    const saved = await prisma.seoArticle.update({
      where: { seoArticleId: article.seoArticleId },
      data: { status: SeoArticleStatus.REJECTED, rejectedReason: input.reason, approvedBy: actorLabel(ctx.user) },
    });
    console.info(`[SEO-MCP] ${ctx.user.username} rejected ${saved.seoArticleId}`);
    return summary(saved);
  },
});

const deleteArticle = tool({
  name: "delete_article",
  title: "Delete an article",
  description:
    "Soft-delete an article (hidden everywhere; the slug stays reserved). A published article leaves the website at once.",
  input: z.object({ id: idInput }),
  annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: true },
  run: async (input, ctx) => {
    const article = await loadArticle({ id: input.id });
    await prisma.seoArticle.update({
      where: { seoArticleId: article.seoArticleId },
      data: { deletedAt: new Date(), deletedBy: actorLabel(ctx.user) },
    });
    if (article.status === SeoArticleStatus.PUBLISHED) revalidateBlog(article.slug);
    console.info(`[SEO-MCP] ${ctx.user.username} deleted ${article.seoArticleId} ${article.slug}`);
    return { id: article.seoArticleId, deleted: true, wasPublished: article.status === SeoArticleStatus.PUBLISHED };
  },
});

export const SEO_MCP_TOOLS: McpTool[] = [
  listArticles,
  getArticle,
  getWritingGuide,
  getSiteContext,
  listKeywords,
  getKeywordBrief,
  createArticle,
  updateArticle,
  setSources,
  publishArticle,
  unpublishArticle,
  rejectArticle,
  deleteArticle,
];

export const SEO_MCP_INSTRUCTIONS = `Back office of ${siteConfig.url} (LG Subscribe Thailand dealer): SEO blog articles in Thai.
- Start with get_writing_guide and get_site_context; prices and specs may only come from them or from pages you opened.
- New articles are always DRAFT. Check get_article review notes, fix them, then publish_article puts it on /blog/<slug>/.
- Sources: titles must say what each page confirms; never cite other LG Subscribe dealers; open every URL you cite.
- Editing a PUBLISHED article changes the live page at once (allowLiveEdit: true).`;
