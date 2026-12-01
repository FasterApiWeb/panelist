import { z } from "zod";

export const createEventSchema = z
  .object({
    name: z.string().min(1, "Event name is required").max(200),
    type: z.enum(["hackathon", "conference", "competition"]),
    description: z.string().optional(),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    timezone: z.string().default("UTC"),
    location: z.string().optional(),
    zoomLink: z.string().url("Invalid URL for zoom link").or(z.literal("")).optional(),
    parkingInfo: z.string().max(1000).optional(),
    isOnline: z.boolean().default(false),
    visibility: z.enum(["public", "invite_only"]).default("public"),
    topics: z.array(z.string()).default([]),
    fields: z.array(z.string()).default([]),
  })
  .refine(
    (data) => {
      if (data.startsAt) return new Date(data.startsAt) > new Date();
      return true;
    },
    { message: "Start date must be in the future", path: ["startsAt"] }
  )
  .refine(
    (data) => {
      if (data.endsAt) return new Date(data.endsAt) > new Date();
      return true;
    },
    { message: "End date must be in the future", path: ["endsAt"] }
  )
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) return new Date(data.endsAt) > new Date(data.startsAt);
      return true;
    },
    { message: "End date must be after start date", path: ["endsAt"] }
  );

export const submissionSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  repoUrl: z.string().url().or(z.literal("")).optional(),
  demoUrl: z.string().url().or(z.literal("")).optional(),
  videoUrl: z.string().url().or(z.literal("")).optional(),
  trackIds: z.array(z.string().uuid()).min(1, "Select at least one track"),
});

export const trackSchema = z.object({
  name: z.string().min(1).max(200),
  prize: z.string().max(500).optional(),
});

export const criterionSchema = z.object({
  name: z.string().min(1).max(200),
  weight: z.number().int().min(1).max(100),
  min: z.number().int().min(0).default(1),
  max: z.number().int().min(1).default(10),
  description: z.string().max(500).optional(),
  isPrimary: z.boolean().default(false),
});

export const updateProfileSchema = z.object({
  name: z.string().min(1).max(100),
  displayName: z.string().max(100).optional().or(z.literal("")),
  handle: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_-]+$/, "Only letters, numbers, hyphens, and underscores")
    .optional()
    .or(z.literal("")),
  city: z.string().max(100).optional().or(z.literal("")),
  headline: z.string().max(160).optional().or(z.literal("")),
  bio: z.string().max(2000).optional().or(z.literal("")),
  skills: z.string().max(500).optional().or(z.literal("")),
  links: z.object({
    website: z.string().url().or(z.literal("")).optional(),
    linkedin: z.string().url().or(z.literal("")).optional(),
    github: z.string().url().or(z.literal("")).optional(),
    twitter: z.string().url().or(z.literal("")).optional(),
    orcid: z.string().url().or(z.literal("")).optional(),
  }).optional(),
});

export const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  draft: ["open", "cancelled"],
  open: ["live", "cancelled"],
  live: ["paused", "grace_time", "submissions_closed"],
  paused: ["live"],
  grace_time: ["submissions_closed"],
  submissions_closed: ["judging"],
  judging: ["results"],
  results: ["certificates"],
};

export function isValidTransition(from: string, to: string): boolean {
  const allowed = VALID_STATUS_TRANSITIONS[from];
  return !!allowed && allowed.includes(to);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .trim()
    .replace(/^-|-$/g, "");
}
