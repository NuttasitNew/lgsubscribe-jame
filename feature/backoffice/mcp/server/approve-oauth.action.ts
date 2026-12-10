"use server";

import { getPrisma } from "@/lib/db/prisma";
import { canAccess } from "@/lib/backoffice/permissions";
import { getBackofficeSession } from "@/lib/backoffice/auth";
import { AUTH_CODE_TTL_MS, randomToken, sha256Hex } from "./oauth-core";
import { buildRedirect, validateAuthorizeRequest } from "./validate-authorize-request";

export type OAuthDecisionResult = { ok: true; redirectTo: string } | { ok: false; message: string };

/**
 * Approves an MCP client for the signed-in backoffice user.
 * @invariant only a signed-in user with seo.manage
 * @invariant the whole request is validated again on the server (client / redirect_uri / PKCE / resource)
 * @invariant only the code's sha256 is stored; the code works once, within 10 minutes
 * @why codes expired for more than a day are deleted here, so no cron is needed
 */
export async function approveOAuth(input: Record<string, string | undefined>): Promise<OAuthDecisionResult> {
  const user = await getBackofficeSession();
  if (!user) return { ok: false, message: "หมดเวลาเข้าสู่ระบบ เข้าสู่ระบบใหม่แล้วลองอีกครั้ง" };
  if (!canAccess(user, "seo.manage")) return { ok: false, message: "บัญชีนี้ไม่มีสิทธิ์จัดการบทความ SEO" };
  const validation = await validateAuthorizeRequest(input);
  if (!validation.ok) return { ok: false, message: validation.message };

  try {
    const prisma = getPrisma();
    const code = randomToken("lgcode_");
    await prisma.mcpOAuthCode.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86_400_000) } } });
    await prisma.mcpOAuthCode.create({
      data: {
        codeHash: sha256Hex(code),
        clientId: validation.params.clientId,
        userId: user.id,
        redirectUri: validation.params.redirectUri,
        codeChallenge: validation.params.codeChallenge,
        scope: validation.scope,
        expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
      },
    });
    console.info(`[MCP-OAUTH-APPROVE] ${user.username} approved "${validation.clientName}" (${validation.redirectHost})`);
    return {
      ok: true,
      redirectTo: buildRedirect(validation.params.redirectUri, { code, state: validation.params.state }),
    };
  } catch (error) {
    console.error("[MCP-OAUTH-APPROVE]", error instanceof Error ? error.message : error);
    return { ok: false, message: "อนุญาตไม่สำเร็จ ลองอีกครั้ง" };
  }
}

/**
 * Sends the user back to the client with error=access_denied.
 * @invariant redirects only to a registered redirect_uri (validated again here)
 */
export async function denyOAuth(input: Record<string, string | undefined>): Promise<OAuthDecisionResult> {
  const validation = await validateAuthorizeRequest(input);
  if (!validation.ok) return { ok: false, message: validation.message };
  return {
    ok: true,
    redirectTo: buildRedirect(validation.params.redirectUri, {
      error: "access_denied",
      error_description: "The user denied access",
      state: validation.params.state,
    }),
  };
}
