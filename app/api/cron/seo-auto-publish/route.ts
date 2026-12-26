import { cronAuthorized } from "@/lib/analytics/cron-auth";
import { runAutoPublish } from "@/feature/backoffice/seo/auto-publish/server/run-auto-publish.helper";

export const maxDuration = 60;

/**
 * @usedBy vercel.json cron (0 2 * * * = 09:00 เวลาไทย)
 * @why ทยอยเผยแพร่ร่าง SEO ตามค่าตั้งในหลังบ้าน (เปิด/ปิด, วันละกี่เรื่อง) — เรียกซ้ำวันเดียวกันไม่เกินโควตา
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response(null, { status: 401 });
  try {
    const result = await runAutoPublish();
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[SEO-AUTOPUB-01] seo-auto-publish failed:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "unknown error" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
