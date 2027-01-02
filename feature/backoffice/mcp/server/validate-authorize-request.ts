import "server-only";

import { headers } from "next/headers";

import { getPrisma } from "@/lib/db/prisma";
import { OAUTH_SCOPE, sameResource } from "./oauth-core";

export type AuthorizeParams = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string | null;
  resource: string | null;
};

export type AuthorizeValidation =
  | { ok: true; params: AuthorizeParams; clientName: string; redirectHost: string; scope: string }
  | { ok: false; message: string };

/** the site's origin inside a server component / server action (Vercel sends x-forwarded-*) */
export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto.split(",")[0]}://${host}`;
}

const text = (value: unknown) => (typeof value === "string" && value.length > 0 && value.length <= 2000 ? value : null);

/**
 * Checks an OAuth authorize request; used both to render the consent page and again when it is approved.
 * @invariant client_id must be registered and redirect_uri must match a registered one exactly — otherwise the page shows
 *   the error and never redirects (an open redirect would leak the code)
 * @invariant response_type=code with PKCE S256 (OAuth 2.1); resource (RFC 8707), if sent, must be this site's /api/mcp/
 */
export async function validateAuthorizeRequest(raw: Record<string, unknown>): Promise<AuthorizeValidation> {
  const clientId = text(raw.client_id);
  const redirectUri = text(raw.redirect_uri);
  if (!clientId || !redirectUri)
    return { ok: false, message: "ลิงก์ขอสิทธิ์ไม่ครบ (ไม่มี client_id หรือ redirect_uri) ลองเชื่อมใหม่จากแอปที่ใช้" };
  const client = await getPrisma().mcpOAuthClient.findUnique({ where: { id: clientId } });
  if (!client) return { ok: false, message: "ไม่รู้จักแอปนี้ (client_id ไม่ถูกต้อง) ลบการเชื่อมต่อในแอปแล้วเชื่อมใหม่" };
  if (!client.redirectUris.includes(redirectUri))
    return { ok: false, message: "ที่อยู่ส่งกลับ (redirect_uri) ไม่ตรงกับที่แอปลงทะเบียนไว้" };
  if (raw.response_type !== "code") return { ok: false, message: "รองรับเฉพาะ response_type=code" };
  const codeChallenge = text(raw.code_challenge);
  if (!codeChallenge || raw.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge))
    return { ok: false, message: "แอปต้องใช้ PKCE แบบ S256" };
  const resource = text(raw.resource);
  if (resource && !sameResource(resource, await requestOrigin()))
    return { ok: false, message: "แอปขอสิทธิ์ให้ที่อยู่อื่นที่ไม่ใช่ MCP ของเว็บนี้" };
  return {
    ok: true,
    params: { clientId, redirectUri, codeChallenge, state: text(raw.state), resource },
    clientName: client.name,
    redirectHost: new URL(redirectUri).host,
    scope: OAUTH_SCOPE,
  };
}

/** redirect back to the client with extra parameters (keeps redirect_uri's own query) */
export function buildRedirect(redirectUri: string, params: Record<string, string | null>) {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(params)) if (value !== null) url.searchParams.set(key, value);
  return url.toString();
}
