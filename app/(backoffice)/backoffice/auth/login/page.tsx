import type { Metadata } from "next";
import { BackofficeLogin } from "@/feature/backoffice/components/backoffice-login";
import { authConfigured } from "@/lib/backoffice/auth";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
};

export const dynamic = "force-dynamic";

export default async function BackofficeLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next } = await searchParams;
  return <BackofficeLogin configured={authConfigured()} next={typeof next === "string" ? next : undefined} />;
}
