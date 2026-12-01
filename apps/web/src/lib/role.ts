export type AppRole = "organizer" | "participant" | "judge" | "mentor" | "speaker";

export const ROLES: { value: AppRole; label: string }[] = [
  { value: "organizer", label: "Organizer" },
  { value: "participant", label: "Participant" },
  { value: "judge", label: "Judge" },
  { value: "mentor", label: "Mentor" },
  { value: "speaker", label: "Speaker" },
];
