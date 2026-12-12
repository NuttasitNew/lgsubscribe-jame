import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { OAuthConsent } from "@/feature/backoffice/mcp/components/oauth-consent";
import { OAuthSessionRetry } from "@/feature/backoffice/mcp/components/oauth-session-retry";
import { validateAuthorizeRequest } from "@/feature/backoffice/mcp/server/validate-authorize-request";
import { getBackofficeSession } from "@/lib/backoffice/auth";
import { canAccess } from "@/lib/backoffice/permissions";

export const metadata: Metadata = { title: "อนุญาตการเชื่อมต่อ MCP" };
export const dynamic = "force-dynamic";

const AUTHORIZE_KEYS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
  "resource",
] as const;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#eef0f2] px-4 py-8 text-[#1d1f22]">{children}</main>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <section className="w-full max-w-md rounded-2xl border border-[#d4d7da] bg-white p-6 sm:p-8">
      <h1 className="text-lg font-semibold">เชื่อมต่อไม่ได้</h1>
      <p className="mt-2 text-sm text-[#4a4f54]">{message}</p>
    </section>
  );
}

/**
 * OAuth 2.1 authorization endpoint for the SEO MCP server.
 * @invariant lives outside (protected) so it can retry once for the SameSite=Strict cookie before sending the user to login
 * @invariant needs a backoffice user with seo.manage; an invalid request shows an error and never redirects
 */
export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params: Record<string, string | undefined> = {};
  for (const key of AUTHORIZE_KEYS) {
    const value = raw[key];
    if (typeof value === "string") params[key] = value;
  }

  const validation = await validateAuthorizeRequest(params);
  if (!validation.ok)
    return (
      <Shell>
        <ErrorCard message={validation.message} />
      </Shell>
    );

  const user = await getBackofficeSession();
  if (!user) {
    if (raw.lg_retry !== "1")
      return (
        <Shell>
          <OAuthSessionRetry />
        </Shell>
      );
    const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]));
    redirect(`/backoffice/auth/login/?next=${encodeURIComponent(`/backoffice/oauth/authorize/?${query}`)}`);
  }
  if (!canAccess(user, "seo.manage"))
    return (
      <Shell>
        <ErrorCard message={`บัญชี ${user.displayName} ไม่มีสิทธิ์จัดการบทความ SEO (seo.manage) ให้เจ้าของระบบเพิ่มสิทธิ์ก่อน`} />
      </Shell>
    );

  return (
    <Shell>
      <OAuthConsent
        params={params}
        clientName={validation.clientName}
        redirectHost={validation.redirectHost}
        accountName={user.displayName}
      />
    </Shell>
  );
}
