import "server-only";

/**
 * CORS for the OAuth/metadata endpoints — some clients (MCP Inspector) run OAuth from their own web page.
 * No cookie is involved (credentials are never sent), so `*` is safe here.
 */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
} as const;

export const corsPreflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });

export const oauthJson = (body: unknown, status = 200, extra?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Pragma: "no-cache",
      ...CORS_HEADERS,
      ...extra,
    },
  });

/** RFC 6749 §5.2 error body */
export const oauthError = (error: string, description: string, status = 400) =>
  oauthJson({ error, error_description: description }, status);

/** reads an OAuth endpoint body: x-www-form-urlencoded (standard) or JSON; unreadable = {} */
export async function readOAuthParams(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const body: unknown = await request.json();
      if (!body || typeof body !== "object") return {};
      return Object.fromEntries(Object.entries(body).filter(([, value]) => typeof value === "string")) as Record<
        string,
        string
      >;
    }
    return Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return {};
  }
}
