import { getAuthorizationServerMetadata } from "@/feature/backoffice/mcp/server/oauth-endpoints";
import { corsPreflight } from "@/feature/backoffice/mcp/server/oauth-http";

/** some MCP clients only probe OpenID discovery; same document as RFC 8414 metadata */
export const dynamic = "force-dynamic";
export const GET = getAuthorizationServerMetadata;
export const OPTIONS = corsPreflight;
