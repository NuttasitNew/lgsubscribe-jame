import { describe, expect, it, vi } from "vitest";
import {
  isBareHostTitle,
  readArticleSources,
  replaceArticleSources,
} from "@/feature/backoffice/mcp/helper/article-sources.helper";
import { buildSourceList } from "@/feature/backoffice/seo/keyword-research/helper/build-source-list.helper";
import {
  isAllowedArticleLink,
  isCompetingLgDealerUrl,
  isReferenceSourceUrl,
} from "@/feature/backoffice/seo/keyword-research/helper/source-policy.helper";
import type { SeoArticleBlock } from "@/feature/backoffice/seo/seo-article/type/seo-article-block.type";

vi.mock("server-only", () => ({}));

const h2 = (text: string): SeoArticleBlock => ({ id: text, type: "heading", level: 2, runs: [{ text }] });
const p = (text: string): SeoArticleBlock => ({ id: text, type: "paragraph", runs: [{ text }] });
let n = 0;
const createId = () => `id${++n}`;

/**
 * @why the sources section used to read "lg.com, lg.com, lg.com" — every title was the host name
 */
describe("source titles from the compare dataset", () => {
  it("names what each page backs up instead of the bare host", () => {
    const sources = buildSourceList({
      brands: ["LG Subscribe", "Coway"],
      rows: [
        {
          criterion: "ค่าบริการเริ่มต้น",
          cells: [
            { value: "590", sourceUrl: "https://www.lg.com/th/subscribe/" },
            { value: "690", sourceUrl: "https://www.coway.co.th/rent" },
          ],
        },
        {
          criterion: "ระยะสัญญา",
          cells: [
            { value: "5 ปี", sourceUrl: "https://www.lg.com/th/subscribe/" },
            { value: "5 ปี", sourceUrl: "https://www.coway.co.th/rent" },
          ],
        },
        { criterion: "บริการล้าง", cells: [{ value: "ทุก 4 เดือน", sourceUrl: "https://www.lg.com/th/subscribe/care/" }, { value: "-", sourceUrl: null }] },
      ],
    });
    expect(sources).toEqual([
      { title: "LG Subscribe: ค่าบริการเริ่มต้น, ระยะสัญญา (lg.com)", url: "https://www.lg.com/th/subscribe/" },
      { title: "Coway: ค่าบริการเริ่มต้น, ระยะสัญญา (coway.co.th)", url: "https://www.coway.co.th/rent" },
      { title: "LG Subscribe: บริการล้าง (lg.com)", url: "https://www.lg.com/th/subscribe/care/" },
    ]);
    expect(sources.some((source) => isBareHostTitle(source.title, source.url))).toBe(false);
  });

  it("numbers pages that back up the same thing", () => {
    const sources = buildSourceList({
      brands: ["LG Subscribe"],
      rows: [
        { criterion: "ราคา", cells: [{ value: "1", sourceUrl: "https://www.lg.com/th/a/" }] },
        { criterion: "ราคา", cells: [{ value: "2", sourceUrl: "https://www.lg.com/th/b/" }] },
      ],
    });
    expect(sources.map((source) => source.title)).toEqual(["LG Subscribe: ราคา (lg.com)", "LG Subscribe: ราคา (lg.com) หน้า 2"]);
  });
});

describe("source policy", () => {
  it("allows government and education references as links", () => {
    expect(isReferenceSourceUrl("https://www.egat.co.th/home/")).toBe(true);
    expect(isReferenceSourceUrl("https://anamai.moph.go.th/th")).toBe(true);
    expect(isReferenceSourceUrl("http://anamai.moph.go.th/th")).toBe(false);
    expect(isReferenceSourceUrl("https://www.coway.co.th/")).toBe(false);
    expect(isAllowedArticleLink("https://www.mea.or.th/")).toBe(true);
    expect(isCompetingLgDealerUrl("https://www.mea.or.th/")).toBe(false);
    expect(isCompetingLgDealerUrl("https://lgsubscribeofficial.com/")).toBe(true);
  });

  it("flags titles that are only a host name", () => {
    expect(isBareHostTitle("lg.com", "https://www.lg.com/th/")).toBe(true);
    expect(isBareHostTitle("www.lg.com", null)).toBe(true);
    expect(isBareHostTitle("LG: ราคาเครื่องกรองน้ำ (lg.com)", "https://www.lg.com/th/")).toBe(false);
  });
});

describe("article sources section", () => {
  const article = [h2("เริ่มต้น"), p("เนื้อหา"), h2("ปิดท้าย"), p("แอดไลน์")];
  const linkable = (url: string) => url.includes("lg.com");

  it("inserts the section before the closing section and links only allowed hosts", () => {
    const blocks = replaceArticleSources(
      article,
      [
        { title: "LG: ราคา", url: "https://www.lg.com/th/" },
        { title: "Coway: ราคา", url: "https://www.coway.co.th/" },
      ],
      linkable,
      createId,
    );
    expect(blocks.map((block) => block.type)).toEqual(["heading", "paragraph", "heading", "bulletList", "heading", "paragraph"]);
    expect(readArticleSources(blocks)).toEqual([
      { title: "LG: ราคา", url: "https://www.lg.com/th/" },
      { title: "Coway: ราคา", url: null },
    ]);
  });

  it("replaces an existing section and removes it when the list is empty", () => {
    const once = replaceArticleSources(article, [{ title: "A", url: "https://www.lg.com/a/" }], linkable, createId);
    const twice = replaceArticleSources(once, [{ title: "B", url: "https://www.lg.com/b/" }], linkable, createId);
    expect(readArticleSources(twice)).toEqual([{ title: "B", url: "https://www.lg.com/b/" }]);
    expect(twice).toHaveLength(article.length + 2);
    expect(replaceArticleSources(twice, [], linkable, createId)).toEqual(article);
  });

  it("appends at the end of a one-section article", () => {
    const blocks = replaceArticleSources([h2("เดียว"), p("x")], [{ title: "A", url: "https://www.lg.com/a/" }], linkable, createId);
    expect(blocks[2].type).toBe("heading");
    expect(blocks[3].type).toBe("bulletList");
  });
});
