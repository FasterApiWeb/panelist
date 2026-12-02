import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  const rawUrl = process.env.POSTGRES_URL ?? process.env.DATABASE_URL!;
  const connectionString = rawUrl.includes("sslmode=")
    ? rawUrl.replace(/sslmode=[^&]+/, "sslmode=no-verify")
    : rawUrl;
  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

let _prisma: PrismaClient | undefined;

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_, prop) {
    if (!_prisma) {
      _prisma = globalForPrisma.prisma ?? createPrismaClient();
      if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = _prisma;
    }
    const value = (_prisma as any)[prop];
    if (typeof value === "function") {
      return value.bind(_prisma);
    }
    return value;
  },
});

export * from "@prisma/client";
