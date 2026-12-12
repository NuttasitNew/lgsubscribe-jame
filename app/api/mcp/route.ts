import {
  handleMcpMethodNotAllowed,
  handleMcpPost,
  handleMcpPreflight,
} from "@/feature/backoffice/mcp/server/mcp-handler";

/** SEO back office MCP server — see feature/backoffice/mcp/README.md */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = handleMcpPost;
export const GET = handleMcpMethodNotAllowed;
export const DELETE = handleMcpMethodNotAllowed;
export const OPTIONS = handleMcpPreflight;
