export const EVENT_ROLES = [
  "organizer",
  "co_organizer",
  "judge",
  "mentor",
  "participant",
  "speaker",
  "volunteer",
] as const;

export const EVENT_STATUSES = [
  "draft",
  "open",
  "live",
  "grace_time",
  "submissions_closed",
  "judging",
  "results",
  "certificates",
  "paused",
  "cancelled",
] as const;

export const EVENT_TYPES = ["hackathon", "conference", "competition"] as const;

export const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ["open", "cancelled"],
  open: ["live", "cancelled"],
  live: ["paused", "grace_time", "submissions_closed"],
  paused: ["live"],
  grace_time: ["submissions_closed"],
  submissions_closed: ["judging"],
  judging: ["results"],
  results: ["certificates"],
};

export const DEFAULT_GRACE_MINUTES = 5;
export const MAX_GRACE_MINUTES = 15;
export const MIN_GRACE_MINUTES = 1;
export const DEFAULT_JUDGES_PER_PROJECT = 3;
export const DEFAULT_SCORE_MIN = 1;
export const DEFAULT_SCORE_MAX = 10;
export const DEFAULT_APPEALS_WINDOW_HOURS = 48;
export const MAX_TEAM_SIZE_DEFAULT = 4;
export const MIN_TEAM_SIZE_DEFAULT = 1;

export const FREE_TIER_LIMITS = {
  liveEventsPerOrganizer: 3,
  participantsPerEvent: 1000,
  submissionFileSizeMb: 50,
  judgesPerEvent: 100,
} as const;
