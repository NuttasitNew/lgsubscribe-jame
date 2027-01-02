import { describe, expect, it } from "vitest";

import {
  blocksToMarkdown,
  markdownToBlocks,
  parseInlineMarkdown,
} from "@/feature/backoffice/mcp/helper/article-markdown.helper";

const ids = () => {
  let next = 0;
  return () => `b${(next += 1)}`;
};

describe("parseInlineMarkdown", () => {
  it("splits bold, italic and links into runs", () => {
    expect(parseInlineMarkdown("ราคา **เริ่มต้น** ดูที่ [LG](https://www.lg.com/th/) หรือ *ถาม*")).toEqual([
      { text: "ราคา " },
      { text: "เริ่มต้น", bold: true },
      { text: " ดูที่ " },
      { text: "LG", link: "https://www.lg.com/th/" },
      { text: " หรือ " },
      { text: "ถาม", italic: true },
    ]);
  });

  it("keeps bold inside a link", () => {
    expect(parseInlineMarkdown("[**สมัคร**](/products/)")).toEqual([
      { text: "สมัคร", bold: true, link: "/products/" },
    ]);
  });

  it("does not treat snake_case words as italic", () => {
    expect(parseInlineMarkdown("ค่า monthly_price ต่อเดือน")).toEqual([{ text: "ค่า monthly_price ต่อเดือน" }]);
  });
});

describe("markdownToBlocks", () => {
  const markdown = [
    "# หัวข้อหลัก",
    "",
    "ย่อหน้าแรก",
    "ต่อบรรทัด",
    "",
    "### หัวข้อย่อย",
    "- ข้อหนึ่ง",
    "- ข้อสอง",
    "",
    "1. ขั้นแรก",
    "2. ขั้นสอง",
    "",
    "> [!WARNING]",
    "> ระวังไฟดูด",
    "",
    "> คำพูดยกมา",
    "",
    "| รุ่น | ราคา |",
    "| --- | --- |",
    "| A | 990 |",
    "",
    "---",
    "",
    '![เครื่องกรองน้ำ](https://example.com/a.jpg "ภาพประกอบ")',
  ].join("\n");

  it("builds every supported block type", () => {
    expect(markdownToBlocks(markdown, ids())).toEqual([
      { id: "b1", type: "heading", level: 2, runs: [{ text: "หัวข้อหลัก" }] },
      { id: "b2", type: "paragraph", runs: [{ text: "ย่อหน้าแรก ต่อบรรทัด" }] },
      { id: "b3", type: "heading", level: 3, runs: [{ text: "หัวข้อย่อย" }] },
      { id: "b4", type: "bulletList", items: [{ runs: [{ text: "ข้อหนึ่ง" }] }, { runs: [{ text: "ข้อสอง" }] }] },
      { id: "b5", type: "numberedList", items: [{ runs: [{ text: "ขั้นแรก" }] }, { runs: [{ text: "ขั้นสอง" }] }] },
      { id: "b6", type: "callout", variant: "warn", runs: [{ text: "ระวังไฟดูด" }] },
      { id: "b7", type: "quote", runs: [{ text: "คำพูดยกมา" }] },
      {
        id: "b8",
        type: "table",
        rows: [
          { cells: [{ runs: [{ text: "รุ่น" }], isHeader: true }, { runs: [{ text: "ราคา" }], isHeader: true }] },
          { cells: [{ runs: [{ text: "A" }] }, { runs: [{ text: "990" }] }] },
        ],
      },
      { id: "b9", type: "divider" },
      { id: "b10", type: "image", url: "https://example.com/a.jpg", alt: "เครื่องกรองน้ำ", caption: "ภาพประกอบ" },
    ]);
  });

  it("round-trips through blocksToMarkdown", () => {
    const blocks = markdownToBlocks(markdown, ids());
    expect(markdownToBlocks(blocksToMarkdown(blocks), ids())).toEqual(blocks);
  });
});
