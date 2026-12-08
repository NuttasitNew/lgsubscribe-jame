import { cronAuthorized } from "@/lib/analytics/cron-auth";
import { isGscConfigured } from "@/lib/gsc/client";
import { syncPageIndexStatus } from "@/lib/gsc/sync-page-index.helper";
import { syncProductQueries } from "@/lib/gsc/sync-product-queries.helper";

export const maxDuration = 300;

/**
 * @usedBy vercel.json:8 cron (45 2 * * *)
 * @why วัดผล SEO หน้าสินค้ารายวัน: สถานะ index ของทุก URL ใน sitemap (URL Inspection) + คำค้นชื่อรุ่นที่พาคนมาหน้า /products/ (Search Analytics)
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response(null, { status: 401 });
  if (!isGscConfigured())
    return Response.json({ skipped: "GSC_CLIENT_EMAIL / GSC_PRIVATE_KEY / GSC_SITE_URL not configured" }, { status: 503 });

  try {
    const index = await syncPageIndexStatus();
    if (index.errors.length) console.error("[SEO-INDEX-02] url inspection errors:", index.errors.slice(0, 10));
    const queries = await syncProductQueries();
    return Response.json({ index, queries }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[SEO-INDEX-01] seo-index-sync failed:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "unknown error" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
