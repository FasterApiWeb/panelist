"use client";

import type { ReactNode } from "react";
import { useRole } from "./role-provider";
import type { AppRole } from "@/lib/role";

export function RoleGate({
  allow,
  adminOverride = false,
  children,
}: {
  allow: AppRole[];
  adminOverride?: boolean;
  children: ReactNode;
}) {
  const { role, isAdmin } = useRole();
  if (adminOverride && isAdmin) return <>{children}</>;
  if (allow.includes(role)) return <>{children}</>;
  return null;
}
