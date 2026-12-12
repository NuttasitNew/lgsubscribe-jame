import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

/**
 * Core of the OAuth 2.1 flow that guards the SEO MCP server (MCP authorization spec 2025-06-18).
 * - The authorization server and the resource (/api/mcp/) live in this app, so issuer = the site's origin.
 * - Access token = HS256 JWT valid for 1 hour, signed with a key derived from BACKOFFICE_SESSION_SECRET plus
 *   a label, so it can never be replayed as a backoffice cookie (and a cookie never verifies as a token).
 * - Codes and refresh tokens are random; the database keeps only their sha256.
 * @why every advertised URL ends in "/" because next.config.ts sets trailingSlash: true — a POST to a path
 *   without the slash would get a 308 that some clients do not follow.
 * @see https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization
 */

export const OAUTH_SCOPE = "seo";
export const ACCESS_TOKEN_TTL_SEC = 60 * 60;
/** a refresh token expires after 60 days without use (every use issues a new one) */
export const REFRESH_TOKEN_TTL_MS = 60 * 86_400_000;
export const AUTH_CODE_TTL_MS = 10 * 60_000;
export const MCP_PATH = "/api/mcp/";
export const AUTHORIZE_PATH = "/backoffice/oauth/authorize/";

export const sha256Hex = (raw: string) => createHash("sha256").update(raw).digest("hex");
export const randomToken = (prefix: string, bytes = 32) => `${prefix}${randomBytes(bytes).toString("base64url")}`;

/** origin as the client called it (Vercel passes the real host in request.url) */
export const originOf = (request: Request) => new URL(request.url).origin;
export const mcpResourceUrl = (origin: string) => `${origin}${MCP_PATH}`;
/** RFC 9728 §3.1 path-suffixed metadata URL, advertised in WWW-Authenticate of /api/mcp/ */
export const protectedResourceMetadataUrl = (origin: string) =>
  `${origin}/.well-known/oauth-protected-resource${MCP_PATH}`;

/** resource indicators may arrive with or without the trailing slash */
export const sameResource = (value: string, origin: string) =>
  value.replace(/\/+$/, "") === mcpResourceUrl(origin).replace(/\/+$/, "");

/** PKCE S256: base64url(sha256(verifier)) must equal the challenge (constant-time compare) */
export function verifyPkceS256(verifier: string, challenge: string) {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const computed = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const expected = Buffer.from(challenge);
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

/** accepted redirect_uri: any https, or http on localhost/127.0.0.1/[::1] (CLI, Claude Code); never a fragment */
export function isAllowedRedirectUri(raw: string) {
  if (raw.length > 500) return false;
  try {
    const url = new URL(raw);
    if (url.hash) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

function accessKey() {
  const secret = process.env.BACKOFFICE_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("BACKOFFICE_SESSION_SECRET is not configured");
  return new Uint8Array(createHash("sha256").update(`${secret}|seo-mcp-oauth-access`).digest());
}

export type AccessTokenClaims = { grantId: number; userId: string };
const ACCESS_TYP = "lg-seo-mcp-access";

/** access token bound to one grant + one backoffice user; aud = this site's /api/mcp/ */
export async function signAccessToken(claims: AccessTokenClaims, origin: string) {
  return new SignJWT({ gid: claims.grantId, typ: ACCESS_TYP, scope: OAUTH_SCOPE })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuer(origin)
    .setAudience(mcpResourceUrl(origin))
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SEC}s`)
    .sign(accessKey());
}

/** checks signature, expiry and audience without touching the database; invalid = null */
export async function verifyAccessToken(token: string, origin: string): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, accessKey(), {
      issuer: origin,
      audience: mcpResourceUrl(origin),
      algorithms: ["HS256"],
    });
    if (payload.typ !== ACCESS_TYP || typeof payload.gid !== "number" || !payload.sub) return null;
    return { grantId: payload.gid, userId: payload.sub };
  } catch {
    return null;
  }
}

export const looksLikeJwt = (value: string) => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value);
