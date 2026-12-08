// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolveDatabaseUrl } from "@/lib/db/database-target";

const url = "postgres://user@db.example/app";

describe("resolveDatabaseUrl", () => {
  it("accepts a local database marked as development", () => {
    expect(resolveDatabaseUrl({ DATABASE_ENV: "development", POSTGRES_PRISMA_URL: url })).toBe(url);
  });

  it("refuses an unmarked local database, the way .env.local holds production", () => {
    expect(() => resolveDatabaseUrl({ NODE_ENV: "development", DATABASE_URL: url })).toThrow(/Refusing/);
    expect(() => resolveDatabaseUrl({ NODE_ENV: "production", DATABASE_URL: url })).toThrow(/Refusing/);
    expect(() => resolveDatabaseUrl({ VERCEL: "1", VERCEL_ENV: "development", DATABASE_URL: url })).toThrow(
      /Refusing/,
    );
  });

  it("allows production locally only with the explicit flag", () => {
    expect(() => resolveDatabaseUrl({ ALLOW_PRODUCTION_DATABASE: "1", DATABASE_URL: url })).toThrow(
      /Refusing/,
    );
    expect(resolveDatabaseUrl({ ALLOW_PRODUCTION_DATABASE: "yes", DATABASE_URL: url })).toBe(url);
  });

  it("trusts Vercel production and preview deployments", () => {
    expect(resolveDatabaseUrl({ VERCEL_ENV: "production", DATABASE_URL: url })).toBe(url);
    expect(resolveDatabaseUrl({ VERCEL_ENV: "preview", POSTGRES_PRISMA_URL: url })).toBe(url);
  });

  it("still requires a connection string", () => {
    expect(() => resolveDatabaseUrl({ DATABASE_ENV: "development" })).toThrow(/Missing/);
  });
});
