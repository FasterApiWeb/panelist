import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockEnsureDbUser, mockDbUser, mockDbUser2 } from "./__mocks__/setup";
import {
  createOrganization,
  updateOrganization,
  deleteOrganization,
} from "./organizations";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
});

describe("createOrganization", () => {
  it("creates organization with name, domain, and ownerId", async () => {
    mockPrisma.organization.create.mockResolvedValue({
      id: "org-1",
      name: "Acme Corp",
      domain: "acme.com",
    });
    const result = await createOrganization({
      name: "Acme Corp",
      domain: "acme.com",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: "org-1" });
    expect(mockPrisma.organization.create).toHaveBeenCalledWith({
      data: {
        ownerId: mockDbUser.id,
        name: "Acme Corp",
        domain: "acme.com",
      },
    });
  });

  it("creates organization without domain", async () => {
    mockPrisma.organization.create.mockResolvedValue({
      id: "org-2",
      name: "NoDomain Inc",
      domain: null,
    });
    const result = await createOrganization({ name: "NoDomain Inc" });
    expect(result.success).toBe(true);
    expect(mockPrisma.organization.create).toHaveBeenCalledWith({
      data: {
        ownerId: mockDbUser.id,
        name: "NoDomain Inc",
        domain: null,
      },
    });
  });

  it("rejects empty name", async () => {
    const result = await createOrganization({ name: "" });
    expect(result.error).toBe("Organization name is required");
  });

  it("rejects whitespace-only name", async () => {
    const result = await createOrganization({ name: "   " });
    expect(result.error).toBe("Organization name is required");
  });

  it("rejects name exceeding 200 characters", async () => {
    const result = await createOrganization({ name: "x".repeat(201) });
    expect(result.error).toBe("Name must be 200 characters or less");
  });

  it("trims name and domain", async () => {
    mockPrisma.organization.create.mockResolvedValue({
      id: "org-3",
      name: "Trimmed",
      domain: "trimmed.com",
    });
    await createOrganization({ name: "  Trimmed  ", domain: "  trimmed.com  " });
    expect(mockPrisma.organization.create).toHaveBeenCalledWith({
      data: {
        ownerId: mockDbUser.id,
        name: "Trimmed",
        domain: "trimmed.com",
      },
    });
  });
});

describe("updateOrganization", () => {
  it("updates organization name and domain for owner", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser.id,
      name: "Old Name",
      domain: "old.com",
    });
    mockPrisma.organization.update.mockResolvedValue({});
    const result = await updateOrganization("org-1", {
      name: "New Name",
      domain: "new.com",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-owner update (SEC-F06)", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser2.id,
      name: "Other Org",
      domain: "other.com",
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    const result = await updateOrganization("org-1", {
      name: "Hijacked",
      domain: "evil.com",
    });
    expect(result.error).toBe("Not authorized");
    expect(mockPrisma.organization.update).not.toHaveBeenCalled();
  });

  it("rejects update when org has null ownerId for non-admin (SEC-F06)", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: null,
      name: "Legacy Org",
      domain: null,
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    const result = await updateOrganization("org-1", { name: "Claimed" });
    expect(result.error).toBe("Not authorized");
    expect(mockPrisma.organization.update).not.toHaveBeenCalled();
  });

  it("allows admin to update another user's organization", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser2.id,
      name: "Other Org",
      domain: null,
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.organization.update.mockResolvedValue({});
    const result = await updateOrganization("org-1", { name: "Admin Updated" });
    expect(result.success).toBe(true);
  });

  it("returns error for nonexistent organization", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue(null);
    const result = await updateOrganization("bad-id", { name: "Name" });
    expect(result.error).toBe("Organization not found");
  });

  it("rejects empty name", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser.id,
    });
    const result = await updateOrganization("org-1", { name: "" });
    expect(result.error).toBe("Organization name is required");
  });
});

describe("deleteOrganization", () => {
  it("deletes organization with no sponsorships for owner", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser.id,
      name: "Acme",
      _count: { sponsors: 0 },
    });
    mockPrisma.organization.delete.mockResolvedValue({});
    const result = await deleteOrganization("org-1");
    expect(result.success).toBe(true);
  });

  it("rejects non-owner deletion (SEC-F06)", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser2.id,
      name: "Other Org",
      _count: { sponsors: 0 },
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    const result = await deleteOrganization("org-1");
    expect(result.error).toBe("Not authorized");
    expect(mockPrisma.organization.delete).not.toHaveBeenCalled();
  });

  it("allows admin to delete another user's organization", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser2.id,
      name: "Other Org",
      _count: { sponsors: 0 },
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.organization.delete.mockResolvedValue({});
    const result = await deleteOrganization("org-1");
    expect(result.success).toBe(true);
  });

  it("rejects deletion when sponsorships exist", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      ownerId: mockDbUser.id,
      _count: { sponsors: 2 },
    });
    const result = await deleteOrganization("org-1");
    expect(result.error).toBe(
      "Remove all sponsorships before deleting this organization",
    );
  });

  it("returns error for nonexistent organization", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue(null);
    const result = await deleteOrganization("bad-id");
    expect(result.error).toBe("Organization not found");
  });
});
