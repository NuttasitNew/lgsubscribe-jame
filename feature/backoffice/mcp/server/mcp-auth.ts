import "server-only";

import { after } from "next/server";

import { getPrisma } from "@/lib/db/prisma";
import type { BackofficeIdentity } from "@/lib/backoffice/permissions";
import { looksLikeJwt, originOf, verifyAccessToken } from "./oauth-core";
import { findMcpEligibleUser } from "./oauth-user";

/** a grant that passed is trusted for 5 minutes on this instance — a revoked grant may keep working up to 5 minutes */
const AUTH_CACHE_MS = 5 * 60_000;
const TOUCH_EVERY_MS = 10 * 60_000;
const grantCache = new Map<number, { user: BackofficeIdentity; expires: number }>();

/** raw OAuth access token from `Authorization: Bearer <jwt>`; anything not shaped like a JWT = null */
export function readMcpBearer(request: Request): string | null {
  const match = /^Bearer\s+(\S+)$/.exec(request.headers.get("authorization")?.trim() ?? "");
  return match && looksLikeJwt(match[1]) ? match[1] : null;
}

/** signature/expiry only, no database — for MCP messages that move no data (notifications) */
export async function hasValidMcpSignature(request: Request) {
  const raw = readMcpBearer(request);
  return !!raw && !!(await verifyAccessToken(raw, originOf(request)));
}

/**
 * Backoffice user behind an MCP request.
 * @invariant JWT must pass signature / 1 h expiry / audience = this site's /api/mcp/ before any database read
 * @invariant grant not revoked, belongs to that user, and the user is still active with seo.manage
 * @invariant a failed lastUsedAt update never breaks the MCP call
 */
export async function authenticateMcp(request: Request): Promise<BackofficeIdentity | null> {
  const raw = readMcpBearer(request);
  if (!raw) return null;
  const claims = await verifyAccessToken(raw, originOf(request));
  if (!claims) return null;
  const now = Date.now();
  const cached = grantCache.get(claims.grantId);
  if (cached && cached.expires > now && cached.user.id === claims.userId) return cached.user;
  grantCache.delete(claims.grantId);

  const prisma = getPrisma();
  const grant = await prisma.mcpOAuthGrant.findUnique({ where: { id: claims.grantId } });
  if (!grant || grant.revokedAt || grant.userId !== claims.userId) return null;
  const user = await findMcpEligibleUser(grant.userId);
  if (!user) return null;

  if (now - (grant.lastUsedAt?.getTime() ?? 0) > TOUCH_EVERY_MS) {
    const touch = async () => {
      try {
        await prisma.mcpOAuthGrant.update({ where: { id: grant.id }, data: { lastUsedAt: new Date() } });
      } catch {
        // best effort
      }
    };
    try {
      after(touch);
    } catch {
      void touch();
    }
  }
  grantCache.set(claims.grantId, { user, expires: now + AUTH_CACHE_MS });
  return user;
}
