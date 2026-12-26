import { beforeEach, describe, expect, it, vi } from "vitest";

const { listPublishedBlogArticles } = vi.hoisted(() => ({ listPublishedBlogArticles: vi.fn() }));
vi.mock("@/feature/backoffice/seo/seo-article/server/public-blog-article.helper", () => ({ listPublishedBlogArticles }));

import * as sitemapRoute from "@/app/sitemap";

const blogUrls = async () => (await sitemapRoute.default()).map((entry) => entry.url).filter((url) => /\/blog\/.+/.test(url));

describe("sitemap.xml", () => {
  beforeEach(() => listPublishedBlogArticles.mockReset());

  it("is rendered per request, with no cached copy to go stale", () => {
    expect(sitemapRoute.dynamic).toBe("force-dynamic");
    expect(sitemapRoute).not.toHaveProperty("revalidate");
  });

  it("lists a newly published article on the very next request", async () => {
    listPublishedBlogArticles.mockResolvedValueOnce([{ slug: "first", updatedAt: "2026-12-25" }]);
    listPublishedBlogArticles.mockResolvedValueOnce([
      { slug: "second", updatedAt: "2026-12-26" },
      { slug: "first", updatedAt: "2026-12-25" },
    ]);
    expect(await blogUrls()).toHaveLength(1);
    expect((await blogUrls())[0]).toMatch(/\/blog\/second\/$/);
  });

  it("fails instead of sending Google a list without the articles when the database is down", async () => {
    listPublishedBlogArticles.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(sitemapRoute.default()).rejects.toThrow("database unavailable");
  });
});
