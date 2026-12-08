/**
 * @why A local machine holds production credentials (`vercel env pull` writes them into `.env.local`),
 * so every database client resolves its URL here. Only a Vercel deployment may use a database without
 * the development marker; anything local must point at a database whose env file says
 * `DATABASE_ENV=development`, or carry the explicit `ALLOW_PRODUCTION_DATABASE=yes` flag.
 * @invariant No local process (next dev, next start, vitest, scripts, prisma CLI) connects to production
 * unless `ALLOW_PRODUCTION_DATABASE=yes` is set for that one command.
 * @usedBy prisma.config.ts, scripts/seed-backoffice-owner.mjs, scripts/import-vercel-traffic.mjs
 * @invariant Plain erasable TypeScript without imports: node scripts and prisma.config.ts load it directly.
 */
type Env = Record<string, string | undefined>;

export const PRODUCTION_DATABASE_FLAG = "ALLOW_PRODUCTION_DATABASE";

export function isVercelDeployment(env: Env) {
  return env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview";
}

export function assertDatabaseTarget(env: Env) {
  if (isVercelDeployment(env) || env.DATABASE_ENV === "development") return;
  if (env[PRODUCTION_DATABASE_FLAG] === "yes") return;
  throw new Error(
    `Refusing to connect: this local process has no DATABASE_ENV=development marker, so its database may be production. ` +
      `Use the development env file (.env.development.local), or set ${PRODUCTION_DATABASE_FLAG}=yes for one deliberate production command.`,
  );
}

/** Returns the pooled connection string after the target check. */
export function resolveDatabaseUrl(env: Env) {
  assertDatabaseTarget(env);
  const url = env.POSTGRES_PRISMA_URL || env.DATABASE_URL;
  if (!url) throw new Error("Missing POSTGRES_PRISMA_URL or DATABASE_URL");
  return url;
}
