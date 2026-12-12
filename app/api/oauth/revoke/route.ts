import { postOAuthRevoke } from "@/feature/backoffice/mcp/server/oauth-endpoints";
import { corsPreflight } from "@/feature/backoffice/mcp/server/oauth-http";

export const dynamic = "force-dynamic";
export const POST = postOAuthRevoke;
export const OPTIONS = corsPreflight;
