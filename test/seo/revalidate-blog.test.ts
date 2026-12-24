import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/seo/prisma", () => ({ default: {} }));

import { getImplicitTags } from "next/dist/server/lib/implicit-tags";
import nextConfig from "@/next.config";
import { revalidateBlog } from "@/feature/backoffice/seo/seo-article/server/public-blog-article.helper";

/** @see node_modules/next/dist/server/web/spec-extension/revalidate.js — same tag format as revalidatePath */
const toTag = (path: string, type?: string) =>
  `_N_T_${path.length > 1 ? path.replace(/\/$/, "") : path}${type ? `/${type}` : ""}`;

describe("revalidateBlog", () => {
  beforeEach(() => revalidatePath.mockClear());

  it("hits a cache tag that the sitemap route really carries", async () => {
    revalidateBlog("some-article");
    const pathname = nextConfig.trailingSlash ? "/sitemap.xml/" : "/sitemap.xml";
    const { tags } = await getImplicitTags("/sitemap.xml/route", pathname, null);
    const requested = revalidatePath.mock.calls.map(([path, type]) => toTag(path, type));
    expect(requested.some((tag) => tags.includes(tag))).toBe(true);
    expect(tags).not.toContain(toTag("/sitemap.xml"));
  });

  it("refreshes the blog index and the article page", () => {
    revalidateBlog("some-article");
    expect(revalidatePath).toHaveBeenCalledWith("/blog/");
    expect(revalidatePath).toHaveBeenCalledWith("/blog/some-article/");
  });
});
