import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";
import { resolveDatabaseUrl } from "@/lib/db/database-target";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  const connectionString = resolveDatabaseUrl(process.env);

  return new PrismaClient({
    adapter: new PrismaNeon({ connectionString }),
    errorFormat: "pretty",
  });
}

/** Returns one lazily-created Prisma client per server process. */
export function getPrisma() {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }

  return globalForPrisma.prisma;
}
