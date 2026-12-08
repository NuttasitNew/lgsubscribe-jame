/**
 * @why รหัส owner หลังบ้านเก็บเป็น hash ทั้งใน env `BACKOFFICE_PASSWORD_HASH` และแถว owner ใน `BackofficeUser`
 * ซึ่งต้องตรงกัน (lib/backoffice/auth.ts) — สคริปต์นี้ตั้งรหัสใหม่ทั้งสองที่ในครั้งเดียวโดยไม่พิมพ์ค่าออกมา
 * รหัสใหม่มาจาก vault: credential-storage run lg-jame --item "Backoffice prod" --purpose "…" -- \
 *   env ALLOW_PRODUCTION_DATABASE=yes node scripts/reset-backoffice-owner-password.mjs
 * @invariant ต้อง redeploy production หลังรัน env ใหม่ถึงจะมีผล และ session เดิมทุกอันจะหลุด
 */
import { execFileSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";
import { resolveDatabaseUrl } from "../lib/db/database-target.ts";
import { hashPassword } from "../lib/backoffice/passwords.ts";

const password = process.env.BACKOFFICE_PASSWORD ?? "";
if (password.length < 12 || password.length > 256) throw new Error("BACKOFFICE_PASSWORD missing or invalid length");
const production = process.env.ALLOW_PRODUCTION_DATABASE === "yes";
loadEnv({ path: production ? ".env.vercel-production.local" : ".env.development.local", quiet: true });

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: resolveDatabaseUrl(process.env) }) });
try {
  const owners = await prisma.backofficeUser.findMany({ where: { isOwner: true }, select: { id: true, username: true } });
  const wanted = (process.env.BACKOFFICE_USERNAME || "admin").trim().toLowerCase();
  const owner = owners.find((o) => o.username === wanted) ?? (owners.length === 1 ? owners[0] : null);
  if (!owner) throw new Error(`Owner not found (owners: ${owners.map((o) => o.username).join(", ") || "none"})`);
  const passwordHash = hashPassword(password);
  if (production)
    execFileSync("vercel", ["env", "add", "BACKOFFICE_PASSWORD_HASH", "--environment", "production", "--force", "--sensitive", "--yes", "--value", passwordHash], {
      stdio: ["ignore", "ignore", "inherit"],
    });
  await prisma.backofficeUser.update({ where: { id: owner.id }, data: { passwordHash } });
  console.log(`Owner password reset for username: ${owner.username}${production ? " (Vercel env updated, redeploy needed)" : ""}`);
} finally {
  await prisma.$disconnect();
}
