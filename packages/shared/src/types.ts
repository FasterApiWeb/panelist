export type EventRoleType =
  | "organizer"
  | "co_organizer"
  | "judge"
  | "mentor"
  | "participant"
  | "speaker"
  | "volunteer";

export type EventStatus =
  | "draft"
  | "open"
  | "live"
  | "grace_time"
  | "submissions_closed"
  | "judging"
  | "results"
  | "certificates"
  | "paused"
  | "cancelled";

export type EventType = "hackathon" | "conference" | "competition";

export type DeadlineKind =
  | "registration"
  | "team_lock"
  | "submission"
  | "judging";

export interface TimerState {
  id: string;
  name: string;
  endsAt: string;
  pausedAt: string | null;
  graceMinutes: number;
  remainingMs: number;
}
