import "server-only";

import { z } from "zod";

import type { BackofficeIdentity } from "@/lib/backoffice/permissions";

import { authenticateMcp, hasValidMcpSignature } from "./mcp-auth";
import { originOf, protectedResourceMetadataUrl } from "./oauth-core";
import { SEO_MCP_INSTRUCTIONS, SEO_MCP_TOOLS, ToolError, type McpTool } from "./seo-mcp-tools";

/**
 * Stateless MCP server over Streamable HTTP (spec 2025-06-18), hand-written JSON-RPC so no SDK dependency is added.
 * - POST one JSON-RPC message (or a batch) → application/json reply; notifications → 202 with no body
 * - GET (server-to-client stream) and DELETE (session end) → 405: there is no session and nothing to push
 * @see https://modelcontextprotocol.io/specification/2025-06-18/basic/transports
 */

const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "lg-subscribe-seo", title: "LG Subscribe SEO back office", version: "1.0.0" };
const MAX_BODY_BYTES = 512 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
} as const;

type RpcId = string | number | null;
type RpcMessage = { jsonrpc?: unknown; id?: RpcId; method?: unknown; params?: unknown };

const json = (body: unknown, status = 200, extra?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS, ...extra },
  });

const rpcError = (id: RpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const rpcResult = (id: RpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });

/**
 * 401 per MCP authorization: resource_metadata tells the client where to start OAuth.
 * A token that was sent but does not work → error="invalid_token" so the client refreshes or asks again.
 * @invariant header values stay ASCII
 */
function unauthorized(request: Request) {
  const hadToken = !!request.headers.get("authorization");
  const challenge = [
    'Bearer realm="lg-subscribe-seo"',
    `resource_metadata="${protectedResourceMetadataUrl(originOf(request))}"`,
    'scope="seo"',
    ...(hadToken
      ? ['error="invalid_token"', 'error_description="Token is invalid, expired, revoked, or the account lacks seo.manage"']
      : []),
  ].join(", ");
  return json({ error: "unauthorized", message: "Sign in through OAuth with a back office account that has seo.manage" }, 401, {
    "WWW-Authenticate": challenge,
  });
}

const toolJsonSchemas = new Map<string, unknown>();
function inputSchemaOf(tool: McpTool) {
  let schema = toolJsonSchemas.get(tool.name);
  if (!schema) {
    const { $schema: _ignored, ...rest } = z.toJSONSchema(tool.input, { io: "input", unrepresentable: "any" }) as Record<
      string,
      unknown
    >;
    schema = rest;
    toolJsonSchemas.set(tool.name, schema);
  }
  return schema;
}

const toolText = (value: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

const zodMessage = (error: z.ZodError) =>
  error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");

async function handleMessage(message: RpcMessage, user: BackofficeIdentity | null): Promise<object | null> {
  const id = message.id ?? null;
  const isNotification = message.id === undefined;
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string")
    return isNotification ? null : rpcError(id, -32600, "Invalid Request");
  if (message.method.startsWith("notifications/")) return null;

  const params = (message.params && typeof message.params === "object" ? message.params : {}) as Record<string, unknown>;
  switch (message.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return rpcResult(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: SEO_MCP_INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, {
        tools: SEO_MCP_TOOLS.map((tool) => ({
          name: tool.name,
          title: tool.title,
          description: tool.description,
          inputSchema: inputSchemaOf(tool),
          ...(tool.annotations ? { annotations: tool.annotations } : {}),
        })),
      });
    case "tools/call": {
      const tool = SEO_MCP_TOOLS.find((candidate) => candidate.name === params.name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${String(params.name)}`);
      if (!user) return rpcResult(id, toolText("Not authorized: sign in again", true));
      const parsed = tool.input.safeParse(params.arguments ?? {});
      if (!parsed.success) return rpcResult(id, toolText(`Invalid arguments: ${zodMessage(parsed.error)}`, true));
      try {
        return rpcResult(id, toolText(await tool.run(parsed.data as never, { user })));
      } catch (error) {
        if (error instanceof ToolError) return rpcResult(id, toolText(error.message, true));
        console.error(`[SEO-MCP] ${tool.name}`, error instanceof Error ? error.message : error);
        return rpcResult(id, toolText("The server failed to run this tool. Try again; if it repeats, report it.", true));
      }
    }
    case "resources/list":
      return rpcResult(id, { resources: [] });
    case "prompts/list":
      return rpcResult(id, { prompts: [] });
    default:
      return isNotification ? null : rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

/**
 * @invariant every request carries a valid OAuth access token; data-moving requests re-check the grant and seo.manage
 *   (cached 5 minutes per grant) — notifications only check the token signature, so they never wake the database
 */
export async function handleMcpPost(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return json(rpcError(null, -32600, "Request too large"), 413);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(rpcError(null, -32700, "Parse error"), 400);
  }
  const messages = (Array.isArray(body) ? body : [body]) as RpcMessage[];
  if (messages.length === 0 || messages.length > 20) return json(rpcError(null, -32600, "Invalid Request"), 400);

  const onlyNotifications = messages.every(
    (message) => message && typeof message === "object" && message.id === undefined,
  );
  const user = onlyNotifications ? null : await authenticateMcp(request);
  if (onlyNotifications ? !(await hasValidMcpSignature(request)) : !user) return unauthorized(request);

  const replies = (await Promise.all(messages.map((message) => handleMessage(message ?? {}, user)))).filter(
    (reply): reply is object => reply !== null,
  );
  if (replies.length === 0) return new Response(null, { status: 202, headers: CORS });
  return json(Array.isArray(body) ? replies : replies[0]);
}

export const handleMcpMethodNotAllowed = () =>
  json(rpcError(null, -32000, "Method not allowed: this server is stateless, use POST"), 405, { Allow: "POST, OPTIONS" });

export const handleMcpPreflight = () => new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
