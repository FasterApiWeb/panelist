import { vi } from "vitest";

export const mockUser = { id: "auth-user-1", email: "test@example.com" };
export const mockDbUser = {
  id: "db-user-1",
  email: "test@example.com",
  name: "Test User",
  isAdmin: false,
  attested18PlusAt: null as Date | null,
  dob: null as Date | null,
};
export const mockDbUser2 = {
  id: "db-user-2",
  email: "other@example.com",
  name: "Other User",
  isAdmin: false,
  attested18PlusAt: null as Date | null,
  dob: null as Date | null,
};

export const mockGetUser = vi.fn().mockResolvedValue(mockUser);
export const mockRequireUser = vi.fn().mockResolvedValue(mockUser);
export const mockEnsureDbUser = vi.fn().mockResolvedValue(mockDbUser);

vi.mock("@/lib/auth", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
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
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
  eventRole: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  },
  organization: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  organizationMember: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  sponsor: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    upsert: vi.fn(),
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
    update: vi.fn(),
  },
  profile: {
    upsert: vi.fn(),
  },
  rubric: {
    create: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
  },
  criterion: {
    create: vi.fn(),
    updateMany: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
  },
  result: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  team: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
  },
  teamMember: {
    create: vi.fn(),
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
    findMany: vi.fn(),
  },
  track: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
  },
  prize: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  comparison: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  submission: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  ticket: {
    create: vi.fn(),
    createMany: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  audienceVote: {
    create: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
  },
  mentorRequest: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  certificate: {
    create: vi.fn(),
    createMany: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  sponsorshipRequest: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  question: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  answer: {
    create: vi.fn(),
  },
  assignment: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  score: {
    upsert: vi.fn(),
  },
  feedback: {
    upsert: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
    cb(mockPrisma),
  ),
};

vi.mock("@panelist/db", () => ({
  prisma: mockPrisma,
  Prisma: { InputJsonValue: {} },
}));
