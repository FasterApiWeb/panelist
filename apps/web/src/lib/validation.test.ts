import { describe, it, expect } from "vitest";
import {
  slugify,
  isValidTransition,
  VALID_STATUS_TRANSITIONS,
  createEventSchema,
  submissionSchema,
  trackSchema,
  criterionSchema,
  updateProfileSchema,
} from "./validation";

describe("slugify", () => {
  it("converts text to lowercase kebab-case", () => {
    expect(slugify("Hello World")).toBe("hello-world");
  });

  it("strips special characters", () => {
    expect(slugify("My Event! @2024")).toBe("my-event-2024");
  });

  it("collapses multiple dashes", () => {
    expect(slugify("too---many---dashes")).toBe("too-many-dashes");
  });

  it("trims leading and trailing dashes", () => {
    expect(slugify("--trimmed--")).toBe("trimmed");
  });

  it("handles underscores as separators", () => {
    expect(slugify("snake_case_name")).toBe("snake-case-name");
  });

  it("handles empty string", () => {
    expect(slugify("")).toBe("");
  });

  it("handles unicode and emoji by stripping them", () => {
    expect(slugify("café résumé")).toBe("caf-rsum");
  });
});

describe("isValidTransition", () => {
  it("allows draft -> open", () => {
    expect(isValidTransition("draft", "open")).toBe(true);
  });

  it("allows draft -> cancelled", () => {
    expect(isValidTransition("draft", "cancelled")).toBe(true);
  });

  it("rejects draft -> live (must go through open)", () => {
    expect(isValidTransition("draft", "live")).toBe(false);
  });

  it("allows live -> paused", () => {
    expect(isValidTransition("live", "paused")).toBe(true);
  });

  it("allows paused -> live (resume)", () => {
    expect(isValidTransition("paused", "live")).toBe(true);
  });

  it("rejects results -> draft (no going backward)", () => {
    expect(isValidTransition("results", "draft")).toBe(false);
  });

  it("allows judging -> results", () => {
    expect(isValidTransition("judging", "results")).toBe(true);
  });

  it("allows results -> certificates", () => {
    expect(isValidTransition("results", "certificates")).toBe(true);
  });

  it("returns false for unknown status", () => {
    expect(isValidTransition("nonexistent", "open")).toBe(false);
  });

  it("covers all defined statuses", () => {
    const statuses = Object.keys(VALID_STATUS_TRANSITIONS);
    expect(statuses).toContain("draft");
    expect(statuses).toContain("open");
    expect(statuses).toContain("live");
    expect(statuses).toContain("paused");
    expect(statuses).toContain("grace_time");
    expect(statuses).toContain("submissions_closed");
    expect(statuses).toContain("judging");
    expect(statuses).toContain("results");
  });
});

describe("createEventSchema", () => {
  const validEvent = {
    name: "Hackathon 2024",
    type: "hackathon" as const,
    description: "A test hackathon",
    timezone: "UTC",
    isOnline: false,
    visibility: "public" as const,
    topics: [],
    fields: [],
  };

  it("accepts valid event data without dates", () => {
    const result = createEventSchema.safeParse(validEvent);
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = createEventSchema.safeParse({ ...validEvent, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid event type", () => {
    const result = createEventSchema.safeParse({ ...validEvent, type: "workshop" });
    expect(result.success).toBe(false);
  });

  it("rejects name exceeding 200 characters", () => {
    const result = createEventSchema.safeParse({ ...validEvent, name: "x".repeat(201) });
    expect(result.success).toBe(false);
  });

  it("accepts valid zoom link", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      zoomLink: "https://zoom.us/j/123",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid zoom link", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      zoomLink: "not-a-url",
    });
    expect(result.success).toBe(false);
  });

  it("accepts empty zoom link", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      zoomLink: "",
    });
    expect(result.success).toBe(true);
  });

  it("rejects end date before start date", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      startsAt: "2099-12-31T00:00:00Z",
      endsAt: "2099-12-30T00:00:00Z",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toContain("endsAt");
    }
  });

  it("accepts end date after start date", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      startsAt: "2099-12-30T00:00:00Z",
      endsAt: "2099-12-31T00:00:00Z",
    });
    expect(result.success).toBe(true);
  });

  it("defaults visibility to public", () => {
    const { visibility, ...withoutVisibility } = validEvent;
    const result = createEventSchema.safeParse(withoutVisibility);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.visibility).toBe("public");
    }
  });
});

describe("submissionSchema", () => {
  it("accepts valid submission", () => {
    const result = submissionSchema.safeParse({
      title: "My Project",
      trackIds: ["550e8400-e29b-41d4-a716-446655440000"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty title", () => {
    const result = submissionSchema.safeParse({
      title: "",
      trackIds: ["550e8400-e29b-41d4-a716-446655440000"],
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty trackIds", () => {
    const result = submissionSchema.safeParse({
      title: "My Project",
      trackIds: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid UUID in trackIds", () => {
    const result = submissionSchema.safeParse({
      title: "My Project",
      trackIds: ["not-a-uuid"],
    });
    expect(result.success).toBe(false);
  });

  it("accepts optional URLs", () => {
    const result = submissionSchema.safeParse({
      title: "My Project",
      trackIds: ["550e8400-e29b-41d4-a716-446655440000"],
      repoUrl: "https://github.com/user/repo",
      demoUrl: "https://demo.example.com",
      videoUrl: "https://youtube.com/watch?v=abc",
    });
    expect(result.success).toBe(true);
  });

  it("rejects title exceeding 300 characters", () => {
    const result = submissionSchema.safeParse({
      title: "x".repeat(301),
      trackIds: ["550e8400-e29b-41d4-a716-446655440000"],
    });
    expect(result.success).toBe(false);
  });
});

describe("trackSchema", () => {
  it("accepts valid track", () => {
    const result = trackSchema.safeParse({ name: "AI Track" });
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = trackSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("accepts optional prize", () => {
    const result = trackSchema.safeParse({ name: "AI Track", prize: "$1000" });
    expect(result.success).toBe(true);
  });
});

describe("criterionSchema", () => {
  it("accepts valid criterion", () => {
    const result = criterionSchema.safeParse({ name: "Innovation", weight: 30 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.min).toBe(1);
      expect(result.data.max).toBe(10);
    }
  });

  it("rejects weight below 1", () => {
    const result = criterionSchema.safeParse({ name: "Innovation", weight: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects weight above 100", () => {
    const result = criterionSchema.safeParse({ name: "Innovation", weight: 101 });
    expect(result.success).toBe(false);
  });

  it("allows custom min/max range", () => {
    const result = criterionSchema.safeParse({
      name: "Innovation",
      weight: 30,
      min: 0,
      max: 5,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.min).toBe(0);
      expect(result.data.max).toBe(5);
    }
  });
});

describe("updateProfileSchema", () => {
  it("accepts valid profile", () => {
    const result = updateProfileSchema.safeParse({
      name: "John Doe",
      handle: "johndoe",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty name", () => {
    const result = updateProfileSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects handle with special characters", () => {
    const result = updateProfileSchema.safeParse({
      name: "John",
      handle: "john@doe",
    });
    expect(result.success).toBe(false);
  });

  it("accepts handle with hyphens and underscores", () => {
    const result = updateProfileSchema.safeParse({
      name: "John",
      handle: "john-doe_123",
    });
    expect(result.success).toBe(true);
  });

  it("rejects handle shorter than 3 characters", () => {
    const result = updateProfileSchema.safeParse({
      name: "John",
      handle: "jd",
    });
    expect(result.success).toBe(false);
  });

  it("accepts valid social links", () => {
    const result = updateProfileSchema.safeParse({
      name: "John",
      links: {
        github: "https://github.com/johndoe",
        linkedin: "https://linkedin.com/in/johndoe",
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid URL in links", () => {
    const result = updateProfileSchema.safeParse({
      name: "John",
      links: { github: "not-a-url" },
    });
    expect(result.success).toBe(false);
  });
});
