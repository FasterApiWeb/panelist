import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function getConnectionString(): string {
  const ctx = (globalThis as any)[Symbol.for("__cloudflare-context__")];
  if (ctx?.env?.HYPERDRIVE) {
    return ctx.env.HYPERDRIVE.connectionString;
  }
  return process.env.DATABASE_URL!;
}

function createPrismaClient() {
  const pool = new pg.Pool({ connectionString: getConnectionString() });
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
