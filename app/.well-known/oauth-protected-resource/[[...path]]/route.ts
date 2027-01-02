import { getProtectedResourceMetadata } from "@/feature/backoffice/mcp/server/oauth-endpoints";
import { corsPreflight } from "@/feature/backoffice/mcp/server/oauth-http";

export const dynamic = "force-dynamic";
export const GET = getProtectedResourceMetadata;
export const OPTIONS = corsPreflight;
