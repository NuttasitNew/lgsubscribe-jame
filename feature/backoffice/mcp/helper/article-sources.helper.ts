import type { SeoArticleBlock, SeoArticleTextRun } from "../../seo/seo-article/type/seo-article-block.type";

/**
 * The "แหล่งอ้างอิง" (sources) section of an article: one level-2 heading followed by a bullet list.
 * @why pure — used by MCP tools (set_sources, quality notes) and tests
 */
export const SOURCES_HEADING = "แหล่งอ้างอิง";

export type ArticleSource = { title: string; url: string | null };

const headingText = (block: SeoArticleBlock) =>
  block.type === "heading" ? block.runs.map((run) => run.text).join("").trim() : "";

/** index range [start, end) of the sources section, or null when there is none */
export function findSourcesSection(blocks: SeoArticleBlock[]): { start: number; end: number } | null {
  const start = blocks.findIndex((block) => block.type === "heading" && headingText(block) === SOURCES_HEADING);
  if (start < 0) return null;
  let end = start + 1;
  while (end < blocks.length && !(blocks[end].type === "heading" && (blocks[end] as { level: number }).level === 2))
    end += 1;
  return { start, end };
}

/** sources listed in the article (title text + first link of each item) */
export function readArticleSources(blocks: SeoArticleBlock[]): ArticleSource[] {
  const section = findSourcesSection(blocks);
  if (!section) return [];
  return blocks.slice(section.start + 1, section.end).flatMap((block) =>
    block.type === "bulletList" || block.type === "numberedList"
      ? block.items.map((item) => ({
          title: item.runs.map((run) => run.text).join("").trim(),
          url: item.runs.find((run) => run.link)?.link ?? null,
        }))
      : [],
  );
}

/**
 * Replaces the sources section (or inserts it before the closing level-2 heading — the LINE call to action —
 * or at the end when the article has only one section). An empty list removes the section.
 * @param linkable decides which URLs may be links; the others are listed as plain text
 */
export function replaceArticleSources(
  blocks: SeoArticleBlock[],
  sources: { title: string; url: string }[],
  linkable: (url: string) => boolean,
  createId: () => string,
): SeoArticleBlock[] {
  const section = findSourcesSection(blocks);
  const without = section ? [...blocks.slice(0, section.start), ...blocks.slice(section.end)] : blocks;
  if (sources.length === 0) return without;

  const list: SeoArticleBlock[] = [
    { id: createId(), type: "heading", level: 2, runs: [{ text: SOURCES_HEADING }] },
    {
      id: createId(),
      type: "bulletList",
      items: sources.map((source) => ({
        runs: [
          linkable(source.url)
            ? ({ text: source.title, link: source.url } satisfies SeoArticleTextRun)
            : ({ text: source.title } satisfies SeoArticleTextRun),
        ],
      })),
    },
  ];
  const at = section
    ? section.start
    : (() => {
        const h2 = without.map((block, index) => (block.type === "heading" && block.level === 2 ? index : -1)).filter((i) => i >= 0);
        return h2.length >= 2 ? h2[h2.length - 1] : without.length;
      })();
  return [...without.slice(0, at), ...list, ...without.slice(at)];
}

/** a title that is just the host name ("lg.com") tells the reader nothing — the original bug */
export function isBareHostTitle(title: string, url: string | null) {
  const cleaned = title.trim().toLowerCase().replace(/^www\./, "");
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned)) return true;
  if (!url) return false;
  try {
    return cleaned === new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return false;
  }
}
