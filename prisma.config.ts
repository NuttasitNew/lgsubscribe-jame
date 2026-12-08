import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";
import { assertDatabaseTarget, isVercelDeployment, PRODUCTION_DATABASE_FLAG } from "./lib/db/database-target";

/**
 * @why Prisma CLI on a local machine targets the development database by default. Production
 * migrations need `ALLOW_PRODUCTION_DATABASE=yes`, which switches to the production env file
 * (`.env.vercel-production.local`, which Next.js never auto-loads).
 * @invariant Never load `.env.local`: `vercel env pull` writes production credentials there.
 * @see lib/db/database-target.ts
 */
if (!isVercelDeployment(process.env)) {
  const production = process.env[PRODUCTION_DATABASE_FLAG] === "yes";
  loadEnv({ path: production ? ".env.vercel-production.local" : ".env.development.local", quiet: true });
}

const url = process.env.DATABASE_URL_UNPOOLED;
if (url) assertDatabaseTarget(process.env);

export default defineConfig({
  schema: "./prisma/schema.prisma",
  migrations: {
    path: "./prisma/migrations",
  },
  datasource: {
    url,
  },
});
