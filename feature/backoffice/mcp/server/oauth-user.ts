import "server-only";

import { getPrisma } from "@/lib/db/prisma";
import { canAccess, type BackofficeIdentity } from "@/lib/backoffice/permissions";

/**
 * Backoffice user that may use the SEO MCP server: active and holding seo.manage (owners always do).
 * @invariant checked on every token issue/refresh and (cached 5 minutes) on every MCP call
 */
export async function findMcpEligibleUser(userId: string): Promise<BackofficeIdentity | null> {
  if (!/^[a-f0-9-]{36}$/.test(userId)) return null;
  const user = await getPrisma().backofficeUser.findUnique({ where: { id: userId } });
  if (!user?.isActive || !canAccess(user, "seo.manage")) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    permissions: user.permissions,
    isOwner: user.isOwner,
  };
}
