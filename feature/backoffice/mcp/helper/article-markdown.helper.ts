import type {
  SeoArticleBlock,
  SeoArticleCalloutVariant,
  SeoArticleListItem,
  SeoArticleTableRow,
  SeoArticleTextRun,
} from "../../seo/seo-article/type/seo-article-block.type";

/**
 * Markdown ⇄ article blocks, so an agent (MCP / CLI) can read and write articles as plain markdown.
 * Supported: `##`/`###` headings (`#` becomes h2 — h1 is the title), paragraphs, `-`/`*` and `1.` lists,
 * `> quote`, GitHub callouts (`> [!TIP]`, `> [!WARNING]`, `> [!NOTE]`), `---`, `![alt](url "caption")`
 * on its own line, pipe tables, and inline `**bold**`, `*italic*`/`_italic_`, `[text](url)`.
 * @why pure and dependency-free: no parser package, ids are injected so tests are deterministic
 */

type CreateId = () => string;

const CALLOUT_MARKERS: Record<string, SeoArticleCalloutVariant> = {
  TIP: "tip",
  IMPORTANT: "tip",
  WARNING: "warn",
  CAUTION: "warn",
  NOTE: "info",
  INFO: "info",
};
const CALLOUT_LABELS: Record<SeoArticleCalloutVariant, string> = { tip: "TIP", warn: "WARNING", info: "NOTE" };

const INLINE_PATTERN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|(?<![\w])_([^_\s][^_]*)_(?![\w])/g;

/** inline markdown → runs (adjacent runs with the same style are merged) */
export function parseInlineMarkdown(text: string, base: Omit<SeoArticleTextRun, "text"> = {}): SeoArticleTextRun[] {
  const runs: SeoArticleTextRun[] = [];
  const push = (run: SeoArticleTextRun) => {
    if (!run.text) return;
    const last = runs[runs.length - 1];
    if (last && !!last.bold === !!run.bold && !!last.italic === !!run.italic && last.link === run.link) {
      last.text += run.text;
      return;
    }
    runs.push(run);
  };
  const styled = (value: string, style: Omit<SeoArticleTextRun, "text">): SeoArticleTextRun => {
    const run: SeoArticleTextRun = { text: value };
    if (style.bold) run.bold = true;
    if (style.italic) run.italic = true;
    if (style.link) run.link = style.link;
    return run;
  };

  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    push(styled(text.slice(cursor, index), base));
    const [, linkText, linkUrl, boldText, italicStar, italicUnderscore] = match;
    if (linkText !== undefined) {
      for (const run of parseInlineMarkdown(linkText, { ...base, link: linkUrl })) push(run);
    } else if (boldText !== undefined) {
      for (const run of parseInlineMarkdown(boldText, { ...base, bold: true })) push(run);
    } else {
      for (const run of parseInlineMarkdown(italicStar ?? italicUnderscore ?? "", { ...base, italic: true }))
        push(run);
    }
    cursor = index + match[0].length;
  }
  push(styled(text.slice(cursor), base));
  return runs;
}

const splitTableRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));

const isTableSeparator = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const IMAGE = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;

/** markdown → article blocks */
export function markdownToBlocks(markdown: string, createId: CreateId): SeoArticleBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: SeoArticleBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) {
      index += 1;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      blocks.push({
        id: createId(),
        type: "heading",
        level: heading[1].length >= 3 ? 3 : 2,
        runs: parseInlineMarkdown(heading[2]),
      });
      index += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ id: createId(), type: "divider" });
      index += 1;
      continue;
    }

    const image = IMAGE.exec(trimmed);
    if (image) {
      blocks.push({
        id: createId(),
        type: "image",
        url: image[2],
        alt: image[1],
        ...(image[3] ? { caption: image[3] } : {}),
      });
      index += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoted: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quoted.push(lines[index].trim().replace(/^>\s?/, ""));
        index += 1;
      }
      const marker = /^\[!(\w+)\]\s*(.*)$/.exec(quoted[0] ?? "");
      const variant = marker ? CALLOUT_MARKERS[marker[1].toUpperCase()] : undefined;
      if (variant) {
        const body = [marker?.[2] ?? "", ...quoted.slice(1)].filter((part) => part.trim()).join(" ");
        blocks.push({ id: createId(), type: "callout", variant, runs: parseInlineMarkdown(body) });
      } else {
        blocks.push({ id: createId(), type: "quote", runs: parseInlineMarkdown(quoted.join(" ").trim()) });
      }
      continue;
    }

    if (trimmed.startsWith("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const rows: SeoArticleTableRow[] = [
        { cells: splitTableRow(trimmed).map((cell) => ({ runs: parseInlineMarkdown(cell), isHeader: true })) },
      ];
      index += 2;
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push({ cells: splitTableRow(lines[index]).map((cell) => ({ runs: parseInlineMarkdown(cell) })) });
        index += 1;
      }
      blocks.push({ id: createId(), type: "table", rows });
      continue;
    }

    const listPattern = BULLET.test(line) ? BULLET : NUMBERED.test(line) ? NUMBERED : null;
    if (listPattern) {
      const items: SeoArticleListItem[] = [];
      while (index < lines.length) {
        const current = lines[index];
        const item = listPattern.exec(current);
        if (item) {
          items.push({ runs: parseInlineMarkdown(item[1].trim()) });
        } else if (current.trim() && /^\s{2,}/.test(current) && items.length > 0) {
          const last = items[items.length - 1];
          last.runs = parseInlineMarkdown(`${runsToMarkdown(last.runs)} ${current.trim()}`);
        } else {
          break;
        }
        index += 1;
      }
      blocks.push({ id: createId(), type: listPattern === BULLET ? "bulletList" : "numberedList", items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index].trim();
      if (
        !current ||
        /^#{1,6}\s/.test(current) ||
        current.startsWith(">") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(current) ||
        IMAGE.test(current) ||
        BULLET.test(lines[index]) ||
        NUMBERED.test(lines[index]) ||
        (current.startsWith("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1]))
      )
        break;
      paragraph.push(current);
      index += 1;
    }
    blocks.push({ id: createId(), type: "paragraph", runs: parseInlineMarkdown(paragraph.join(" ")) });
  }
  return blocks;
}

/** runs → inline markdown */
export function runsToMarkdown(runs: SeoArticleTextRun[]): string {
  return runs
    .map((run) => {
      let text = run.text;
      const lead = /^\s*/.exec(text)?.[0] ?? "";
      const trail = /\s*$/.exec(text)?.[0] ?? "";
      let core = text.trim();
      if (!core) return text;
      if (run.link) core = core.replace(/[[\]]/g, "");
      if (run.italic) core = `*${core}*`;
      if (run.bold) core = `**${core}**`;
      if (run.link) core = `[${core}](${run.link})`;
      text = `${lead}${core}${trail}`;
      return text;
    })
    .join("");
}

/** article blocks → markdown (round-trips with markdownToBlocks, except image width/height) */
export function blocksToMarkdown(blocks: SeoArticleBlock[]): string {
  const parts = blocks.map((block) => {
    switch (block.type) {
      case "paragraph":
        return runsToMarkdown(block.runs);
      case "heading":
        return `${block.level === 3 ? "###" : "##"} ${runsToMarkdown(block.runs)}`;
      case "bulletList":
        return block.items.map((item) => `- ${runsToMarkdown(item.runs)}`).join("\n");
      case "numberedList":
        return block.items.map((item, position) => `${position + 1}. ${runsToMarkdown(item.runs)}`).join("\n");
      case "image":
        return `![${block.alt.replace(/[[\]]/g, "")}](${block.url}${block.caption ? ` "${block.caption.replace(/"/g, "'")}"` : ""})`;
      case "table": {
        const rows = block.rows.map(
          (row) => `| ${row.cells.map((cell) => runsToMarkdown(cell.runs).replace(/\|/g, "\\|")).join(" | ")} |`,
        );
        const width = block.rows[0]?.cells.length ?? 1;
        rows.splice(1, 0, `| ${Array.from({ length: width }, () => "---").join(" | ")} |`);
        return rows.join("\n");
      }
      case "quote":
        return `> ${runsToMarkdown(block.runs)}`;
      case "divider":
        return "---";
      case "callout":
        return `> [!${CALLOUT_LABELS[block.variant]}]\n> ${runsToMarkdown(block.runs)}`;
      default:
        return "";
    }
  });
  return parts.filter(Boolean).join("\n\n");
}
