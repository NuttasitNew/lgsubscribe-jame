import { getAuthorizationServerMetadata } from "@/feature/backoffice/mcp/server/oauth-endpoints";
import { corsPreflight } from "@/feature/backoffice/mcp/server/oauth-http";

export const dynamic = "force-dynamic";
export const GET = getAuthorizationServerMetadata;
export const OPTIONS = corsPreflight;
