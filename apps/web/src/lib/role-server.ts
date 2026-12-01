import { cookies } from "next/headers";
import type { AppRole } from "./role";
import { ROLES } from "./role";

export async function getActiveRole(): Promise<AppRole> {
  const jar = await cookies();
  const raw = jar.get("panelist_role")?.value;
  if (raw && ROLES.some((r) => r.value === raw)) return raw as AppRole;
  return "organizer";
}
