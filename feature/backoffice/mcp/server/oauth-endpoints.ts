import "server-only";

import { getPrisma } from "@/lib/db/prisma";
import {
  ACCESS_TOKEN_TTL_SEC,
  AUTHORIZE_PATH,
  isAllowedRedirectUri,
  mcpResourceUrl,
  OAUTH_SCOPE,
  originOf,
  randomToken,
  REFRESH_TOKEN_TTL_MS,
  sameResource,
  sha256Hex,
  signAccessToken,
  verifyPkceS256,
} from "./oauth-core";
import { CORS_HEADERS, oauthError, oauthJson, readOAuthParams } from "./oauth-http";
import { findMcpEligibleUser } from "./oauth-user";

const RESOURCE_NAME = "LG Subscribe SEO articles";

/** RFC 9728 protected resource metadata — public, no database */
export function getProtectedResourceMetadata(request: Request) {
  const origin = originOf(request);
  return oauthJson(
    {
      resource: mcpResourceUrl(origin),
      authorization_servers: [origin],
      scopes_supported: [OAUTH_SCOPE],
      bearer_methods_supported: ["header"],
      resource_name: RESOURCE_NAME,
    },
    200,
    { "Cache-Control": "public, max-age=3600" },
  );
}

/** RFC 8414 authorization server metadata — public, no database */
export function getAuthorizationServerMetadata(request: Request) {
  const origin = originOf(request);
  return oauthJson(
    {
      issuer: origin,
      authorization_endpoint: `${origin}${AUTHORIZE_PATH}`,
      token_endpoint: `${origin}/api/oauth/token/`,
      registration_endpoint: `${origin}/api/oauth/register/`,
      revocation_endpoint: `${origin}/api/oauth/revoke/`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [OAUTH_SCOPE],
    },
    200,
    { "Cache-Control": "public, max-age=3600" },
  );
}

const MAX_REGISTER_BYTES = 16 * 1024;

/**
 * RFC 7591 dynamic client registration.
 * @invariant public — registering grants nothing; a backoffice user with seo.manage must approve at /backoffice/oauth/authorize/
 * @invariant public clients only (PKCE, no secret); 1-5 redirect_uris, https or http://localhost; name ≤ 100 chars
 * @why same name + redirect_uris returns the existing client (Claude re-registers on every reconnect)
 */
export async function postOAuthRegister(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REGISTER_BYTES)
    return oauthError("invalid_client_metadata", "body too large", 413);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return oauthError("invalid_client_metadata", "body must be a JSON object");
  }

  const uris = body.redirect_uris;
  if (
    !Array.isArray(uris) ||
    uris.length === 0 ||
    uris.length > 5 ||
    !uris.every((uri) => typeof uri === "string" && isAllowedRedirectUri(uri))
  ) {
    return oauthError("invalid_redirect_uri", "redirect_uris needs 1-5 https or http://localhost URLs");
  }
  const redirectUris = [...new Set(uris as string[])].sort();
  const grantTypes = Array.isArray(body.grant_types) ? body.grant_types : ["authorization_code", "refresh_token"];
  if (!grantTypes.includes("authorization_code"))
    return oauthError("invalid_client_metadata", "only authorization_code (+ refresh_token) is supported");
  const name = (typeof body.client_name === "string" ? body.client_name.trim() : "").slice(0, 100) || "MCP client";

  try {
    const prisma = getPrisma();
    const candidates = await prisma.mcpOAuthClient.findMany({ where: { name }, take: 20 });
    const existing = candidates.find(
      (client) => JSON.stringify([...client.redirectUris].sort()) === JSON.stringify(redirectUris),
    );
    const client =
      existing ?? (await prisma.mcpOAuthClient.create({ data: { id: randomToken("lgc_", 16), name, redirectUris } }));
    return oauthJson(
      {
        client_id: client.id,
        client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
        client_name: client.name,
        redirect_uris: client.redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      201,
    );
  } catch (error) {
    console.error("[MCP-OAUTH-REGISTER]", error instanceof Error ? error.message : error);
    return oauthError("server_error", "registration failed, try again", 500);
  }
}

const tokenResponse = async (grant: { id: number; userId: string }, refreshToken: string, origin: string) =>
  oauthJson({
    access_token: await signAccessToken({ grantId: grant.id, userId: grant.userId }, origin),
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL_SEC,
    refresh_token: refreshToken,
    scope: OAUTH_SCOPE,
  });

/**
 * Token endpoint.
 * @invariant public client — proves itself with PKCE S256 (code) or the refresh token it holds
 * @invariant a code is single-use (claimed atomically) within 10 minutes; client_id/redirect_uri must match; resource (if sent) must be /api/mcp/
 * @invariant every issue re-checks that the user is still active with seo.manage
 * @why the refresh token rotates on every use — the old hash stops working
 */
export async function postOAuthToken(request: Request) {
  const params = await readOAuthParams(request);
  const origin = originOf(request);
  try {
    if (params.grant_type === "authorization_code") return await exchangeCode(params, origin);
    if (params.grant_type === "refresh_token") return await refresh(params, origin);
    return oauthError("unsupported_grant_type", "only authorization_code and refresh_token are supported");
  } catch (error) {
    console.error("[MCP-OAUTH-TOKEN]", params.grant_type, error instanceof Error ? error.message : error);
    return oauthError("server_error", "could not issue a token, try again", 500);
  }
}

async function exchangeCode(params: Record<string, string>, origin: string) {
  if (!params.code || !params.redirect_uri || !params.client_id || !params.code_verifier)
    return oauthError("invalid_request", "code, redirect_uri, client_id and code_verifier are required");
  if (params.resource && !sameResource(params.resource, origin))
    return oauthError("invalid_target", "resource is not this site's MCP server");

  const prisma = getPrisma();
  const codeHash = sha256Hex(params.code);
  const claimed = await prisma.mcpOAuthCode.updateMany({
    where: { codeHash, usedAt: null },
    data: { usedAt: new Date() },
  });
  const code = claimed.count === 1 ? await prisma.mcpOAuthCode.findUnique({ where: { codeHash } }) : null;
  if (!code || code.expiresAt.getTime() < Date.now())
    return oauthError("invalid_grant", "code is invalid, expired or already used");
  if (code.clientId !== params.client_id || code.redirectUri !== params.redirect_uri)
    return oauthError("invalid_grant", "client_id or redirect_uri does not match the authorization request");
  if (!verifyPkceS256(params.code_verifier, code.codeChallenge))
    return oauthError("invalid_grant", "code_verifier is invalid");
  if (!(await findMcpEligibleUser(code.userId)))
    return oauthError("invalid_grant", "this account can no longer use the MCP server");

  const refreshToken = randomToken("lgr_");
  const grant = await prisma.mcpOAuthGrant.create({
    data: {
      clientId: code.clientId,
      userId: code.userId,
      scope: code.scope,
      refreshTokenHash: sha256Hex(refreshToken),
      refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      lastUsedAt: new Date(),
    },
    select: { id: true, userId: true },
  });
  return tokenResponse(grant, refreshToken, origin);
}

async function refresh(params: Record<string, string>, origin: string) {
  if (!params.refresh_token || !params.client_id)
    return oauthError("invalid_request", "refresh_token and client_id are required");
  const prisma = getPrisma();
  const oldHash = sha256Hex(params.refresh_token);
  const grant = await prisma.mcpOAuthGrant.findUnique({ where: { refreshTokenHash: oldHash } });
  if (
    !grant ||
    grant.revokedAt ||
    grant.clientId !== params.client_id ||
    grant.refreshExpiresAt.getTime() < Date.now()
  ) {
    return oauthError("invalid_grant", "refresh token is invalid, expired or revoked");
  }
  if (!(await findMcpEligibleUser(grant.userId)))
    return oauthError("invalid_grant", "this account can no longer use the MCP server");

  const refreshToken = randomToken("lgr_");
  const rotated = await prisma.mcpOAuthGrant.updateMany({
    where: { id: grant.id, refreshTokenHash: oldHash, revokedAt: null },
    data: {
      refreshTokenHash: sha256Hex(refreshToken),
      refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      lastUsedAt: new Date(),
    },
  });
  if (rotated.count !== 1) return oauthError("invalid_grant", "refresh token was already used");
  return tokenResponse({ id: grant.id, userId: grant.userId }, refreshToken, origin);
}

/**
 * RFC 7009 revocation — the holder of a refresh token ends its grant.
 * @why always 200 (even for unknown tokens) per spec; an access token (JWT) sent here has no effect and expires within 1 hour
 */
export async function postOAuthRevoke(request: Request) {
  const params = await readOAuthParams(request);
  if (params.token?.startsWith("lgr_")) {
    await getPrisma().mcpOAuthGrant.updateMany({
      where: { refreshTokenHash: sha256Hex(params.token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return new Response(null, { status: 200, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } });
}
