"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import type { AppRole } from "@/lib/role";

interface RoleCtx {
  role: AppRole;
  isAdmin: boolean;
  setRole: (r: AppRole) => void;
}

const RoleContext = createContext<RoleCtx>({
  role: "organizer",
  isAdmin: false,
  setRole: () => {},
});

export function useRole() {
  return useContext(RoleContext);
}

export function RoleProvider({
  initialRole,
  isAdmin,
  children,
}: {
  initialRole: AppRole;
  isAdmin: boolean;
  children: ReactNode;
}) {
  const [role, setRoleState] = useState<AppRole>(initialRole);

  const setRole = useCallback((r: AppRole) => {
    setRoleState(r);
    try {
      document.cookie = `panelist_role=${r};path=/;max-age=31536000;samesite=lax`;
    } catch {}
  }, []);

  return (
    <RoleContext.Provider value={{ role, isAdmin, setRole }}>
      {children}
    </RoleContext.Provider>
  );
}
