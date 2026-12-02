import { vi } from "vitest";

export const mockUser = { id: "supabase-user-1", email: "test@example.com" };
export const mockDbUser = { id: "db-user-1", email: "test@example.com", name: "Test User" };
export const mockDbUser2 = { id: "db-user-2", email: "other@example.com", name: "Other User" };

export const mockRequireUser = vi.fn().mockResolvedValue(mockUser);
export const mockEnsureDbUser = vi.fn().mockResolvedValue(mockDbUser);

vi.mock("@/lib/auth", () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
  ensureDbUser: (...args: unknown[]) => mockEnsureDbUser(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

export const mockPrisma = {
  eventSeries: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  event: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  eventRole: {
    findFirst: vi.fn(),
  },
  organization: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  report: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  result: {
    findUnique: vi.fn(),
  },
  teamMember: {
    findFirst: vi.fn(),
  },
  appeal: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  track: {
    findUnique: vi.fn(),
  },
  comparison: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  submission: {
    findMany: vi.fn(),
  },
};

vi.mock("@panelist/db", () => ({
  prisma: mockPrisma,
  Prisma: { InputJsonValue: {} },
}));
