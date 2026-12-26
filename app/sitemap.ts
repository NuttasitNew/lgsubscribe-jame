import type { MetadataRoute } from "next";
import { listPublishedBlogArticles } from "@/feature/backoffice/seo/seo-article/server/public-blog-article.helper";
import { allProducts } from "@/lib/catalog-products";
import { siteConfig } from "@/lib/site";

/**
 * @why Read from the database on every request. A cached copy (on-demand or timed) is only rebuilt by the first visit
 * after publishing, and that visit can still get the old list; Google comes every few days and would keep missing articles.
 * @invariant A database error must fail the request, never return a list without the articles: Google keeps its last good copy.
 * @usedBy Google Search Console (submitted sitemap), app/robots.ts
 */
export const dynamic = "force-dynamic";

/**
 * @invariant สำคัญ: sitemap นี้มีไว้สำหรับหน้า public เท่านั้น ห้ามเพิ่ม /backoffice หรือหน้าภายในทุกกรณี แม้เปิด Auth แล้ว
 */
const staticPages = [
  "",
  "/products/",
  "/what-is-lg-subscribe/",
  "/application-guide/",
  "/service-and-maintenance/",
  "/faq/",
  "/blog/",
  "/authorized/",
  "/contact/",
  "/privacy-policy/",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date("2026-08-09T00:00:00+07:00");
  const articles = await listPublishedBlogArticles();
  return [
    ...staticPages.map((path, index) => ({
      url: `${siteConfig.url}${path || "/"}`,
      lastModified,
      changeFrequency: index === 0 ? ("weekly" as const) : ("monthly" as const),
      priority: index === 0 ? 1 : path === "/products/" ? 0.9 : 0.8,
    })),
    ...allProducts.map((product) => ({
      url: `${siteConfig.url}/products/${product.slug}/`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...articles.map((article) => ({
      url: `${siteConfig.url}/blog/${article.slug}/`,
      lastModified: new Date(`${article.updatedAt}T00:00:00+07:00`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
