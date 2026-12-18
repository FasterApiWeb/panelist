import { z } from "zod";
import {
  INVITABLE_ROLES,
  ROLE_DECISION_STATUSES,
  SELF_REGISTRATION_ROLES,
} from "./auth-rbac";
import {
  ORGANIZATION_MEMBER_ROLES,
  PREFERRED_CONTACT_METHODS,
  SPONSORSHIP_REQUEST_DIRECTIONS,
  findForbiddenSponsorField,
} from "./sponsors";
import { EVENT_ROLE_TYPES } from "./visibility";

export const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "Invalid ID format",
  );

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "URL must start with http:// or https://");

export const optionalSafeHttpUrlSchema = safeHttpUrlSchema.or(z.literal("")).optional();

export const createEventSchema = z
  .object({
    name: z.string().min(1, "Event name is required").max(200),
    type: z.enum(["hackathon", "conference", "competition"]),
    description: z.string().optional(),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    timezone: z.string().default("UTC"),
    location: z.string().optional(),
    zoomLink: optionalSafeHttpUrlSchema,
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
    { message: "Start date must be in the future", path: ["startsAt"] },
  )
  .refine(
    (data) => {
      if (data.endsAt) return new Date(data.endsAt) > new Date();
      return true;
    },
    { message: "End date must be in the future", path: ["endsAt"] },
  )
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.endsAt) > new Date(data.startsAt);
      }
      return true;
    },
    { message: "End date must be after start date", path: ["endsAt"] },
  );

export const submissionSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  repoUrl: optionalSafeHttpUrlSchema,
  demoUrl: optionalSafeHttpUrlSchema,
  videoUrl: optionalSafeHttpUrlSchema,
  trackIds: z.array(uuidSchema).min(1, "Select at least one track"),
});

export const updateSubmissionSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300),
  description: z.string().max(5000).optional(),
  repoUrl: optionalSafeHttpUrlSchema,
  demoUrl: optionalSafeHttpUrlSchema,
  videoUrl: optionalSafeHttpUrlSchema,
});

export const trackSchema = z.object({
  name: z.string().min(1).max(200),
  prize: z.string().max(500).optional(),
  sponsorId: uuidSchema.optional(),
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
  visibility: z.enum(["public", "private"]).optional(),
  links: z
    .object({
      website: optionalSafeHttpUrlSchema,
      linkedin: optionalSafeHttpUrlSchema,
      github: optionalSafeHttpUrlSchema,
      twitter: optionalSafeHttpUrlSchema,
      orcid: optionalSafeHttpUrlSchema,
    })
    .optional(),
});

export const registerForEventSchema = z.object({
  eventId: uuidSchema,
  role: z.enum(SELF_REGISTRATION_ROLES),
  attested18Plus: z.boolean().optional(),
});

export const inviteToEventSchema = z.object({
  eventId: uuidSchema,
  email: z.string().trim().email("Valid email is required").max(320),
  role: z.enum(INVITABLE_ROLES),
});

export const updateRoleStatusSchema = z.object({
  eventRoleId: uuidSchema,
  newStatus: z.enum(ROLE_DECISION_STATUSES),
});

export const submitComparisonSchema = z.object({
  trackId: uuidSchema,
  winnerId: uuidSchema,
  loserId: uuidSchema,
});

export const scoreSubmissionSchema = z.object({
  assignmentId: uuidSchema,
  scores: z
    .array(
      z.object({
        criterionId: uuidSchema,
        value: z.number().int("Score must be an integer"),
      }),
    )
    .min(1, "At least one score is required"),
  feedback: z
    .object({
      teamVisible: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })
    .optional(),
});

export const submitReportSchema = z.object({
  targetType: z.enum(["submission", "user", "team", "event"], {
    message: "Invalid target type",
  }),
  targetId: uuidSchema,
  reason: z
    .string()
    .trim()
    .min(1, "Report reason is required")
    .max(2000, "Reason must be 2000 characters or less"),
});

export const resolveReportSchema = z.object({
  reportId: uuidSchema,
  status: z.enum(["reviewed", "dismissed"], {
    message: "Status must be reviewed or dismissed",
  }),
  action: z.string().trim().max(500).optional(),
});

export const submitTalkSchema = z.object({
  eventId: uuidSchema,
  title: z.string().trim().min(1, "Title is required").max(300),
  abstract: z.string().trim().max(5000).optional(),
  format: z.enum(["talk", "workshop", "panel"], {
    message: "Invalid talk format",
  }),
});

export const updateTalkStatusSchema = z.object({
  talkId: uuidSchema,
  status: z.enum(["submitted", "accepted", "rejected", "waitlisted", "confirmed"], {
    message: "Invalid talk status",
  }),
});

export const scheduleTalkSchema = z.object({
  talkId: uuidSchema,
  room: z.string().trim().max(200).optional(),
  startsAt: z
    .string()
    .optional()
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      "Invalid start time",
    ),
});

export const createTimerSchema = z.object({
  eventId: uuidSchema,
  name: z.string().trim().min(1, "Timer name is required").max(100),
  durationMinutes: z
    .number()
    .int("Duration must be a whole number of minutes")
    .min(1, "Duration must be at least 1 minute")
    .max(10080, "Duration must be 7 days or less"),
  graceMinutes: z.number().int().min(0).max(1440).optional(),
});

export const togglePublicSponsorProfileSchema = z.object({
  orgId: uuidSchema,
  enabled: z.boolean(),
  sponsorSummary: z
    .string()
    .trim()
    .max(500, "Sponsor summary must be 500 characters or less")
    .optional()
    .nullable(),
});

export const addOrganizationMemberSchema = z.object({
  orgId: uuidSchema,
  email: z.string().trim().email("Valid email is required").max(320),
  role: z.enum(ORGANIZATION_MEMBER_ROLES, {
    message: "Role must be owner or rep",
  }),
});

export const toggleEventSeekingSponsorsSchema = z.object({
  eventId: uuidSchema,
  seekingSponsors: z.boolean(),
});

export const submitSponsorshipRequestSchema = z
  .object({
    eventId: uuidSchema,
    direction: z.enum(SPONSORSHIP_REQUEST_DIRECTIONS).optional(),
    organizationId: uuidSchema.optional(),
    orgName: z
      .string()
      .trim()
      .min(1, "Organization name is required")
      .max(200)
      .optional(),
    contact: z.string().trim().min(1, "Contact info is required").max(300),
    tier: z.string().trim().min(1, "Sponsorship tier is required").max(100),
    message: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.organizationId && !data.orgName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Organization name is required",
        path: ["orgName"],
      });
    }
  });

export const updateSponsorshipStatusSchema = z.object({
  requestId: uuidSchema,
  status: z.enum(["approved", "rejected"], {
    message: "Invalid sponsorship request status",
  }),
});

export const updateWinnerContactConsentSchema = z.object({
  submissionId: uuidSchema,
  sponsorContactConsent: z.boolean(),
  preferredContactMethod: z
    .enum(PREFERRED_CONTACT_METHODS, {
      message: "Preferred contact method must be email or handle_profile",
    })
    .optional()
    .nullable(),
});

export function validateSponsorPayload<T extends z.ZodTypeAny>(
  schema: T,
  raw: unknown,
): { ok: true; data: z.infer<T> } | { ok: false; error: string } {
  const forbidden = findForbiddenSponsorField(raw);
  if (forbidden) {
    return {
      ok: false,
      error: `Payment and hiring field "${forbidden}" is not permitted`,
    };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  return { ok: true, data: parsed.data };
}

export const issueCertificateSchema = z.object({
  eventId: uuidSchema,
  userId: uuidSchema,
  kind: z.enum(
    [
      "organizing",
      "judging",
      "mentoring",
      "participation",
      "winner",
      "speaking",
      "volunteering",
    ],
    { message: "Invalid certificate kind" },
  ),
  trackId: uuidSchema.optional(),
  place: z.number().int().min(1).max(100).optional(),
});

export const bulkIssueCertificatesSchema = z.object({
  eventId: uuidSchema,
  kind: z.enum(
    [
      "participation",
      "judging",
      "mentoring",
      "organizing",
      "speaking",
      "volunteering",
    ],
    { message: "Invalid certificate kind for bulk issue" },
  ),
});

export const createAnnouncementSchema = z.object({
  eventId: uuidSchema,
  body: z.string().trim().min(1, "Announcement body is required").max(5000),
  urgent: z.boolean().optional(),
  pinned: z.boolean().optional(),
  audienceRole: z.enum(EVENT_ROLE_TYPES).optional().or(z.literal("")),
});

export const exportTypeSchema = z
  .enum(["participants", "scores", "results"])
  .default("participants");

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
