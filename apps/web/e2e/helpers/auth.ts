import path from "node:path";

export const PERSONAS = [
  { role: "admin", email: "admin@panelist.dev", name: "Admin User" },
  { role: "organizer", email: "organizer@panelist.dev", name: "Demo Organizer" },
  { role: "co-organizer", email: "co-organizer@panelist.dev", name: "Demo Co-Organizer" },
  { role: "judge", email: "judge@panelist.dev", name: "Demo Judge" },
  { role: "multi-role", email: "multi-role@panelist.dev", name: "Multi-Role User" },
  { role: "participant", email: "participant@panelist.dev", name: "Demo Participant" },
  { role: "mentor", email: "mentor@panelist.dev", name: "Demo Mentor" },
  { role: "speaker", email: "speaker@panelist.dev", name: "Demo Speaker" },
  { role: "sponsor-rep", email: "sponsor-rep@panelist.dev", name: "Demo Sponsor Rep" },
  { role: "unattested", email: "unattested@panelist.dev", name: "Unattested User" },
] as const;

export type PersonaRole = (typeof PERSONAS)[number]["role"];

export const AUTH_DIR = path.resolve(__dirname, "../.auth");

export function authStatePath(role: PersonaRole): string {
  return path.join(AUTH_DIR, `${role}.json`);
}

export const EMPTY_AUTH_STATE = {
  cookies: [],
  origins: [],
};

export const SEEDED_EVENTS = {
  demo: "demo-hackathon-2026",
  judging: "judging-hackathon-2026",
  inviteOnly: "invite-only-summit-2026",
  draft: "draft-event-2026",
  deleted: "deleted-event-2026",
} as const;
