"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import type { AppRole } from "@/lib/role";

interface RoleCtx {
  role: AppRole;
  isAdmin: boolean;
  adminEnabled: boolean;
  setRole: (r: AppRole) => void;
  setAdminEnabled: (v: boolean) => void;
}

const RoleContext = createContext<RoleCtx>({
  role: "organizer",
  isAdmin: false,
  adminEnabled: false,
  setRole: () => {},
  setAdminEnabled: () => {},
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
  const [adminEnabled, setAdminEnabledState] = useState(false);

  const setRole = useCallback((r: AppRole) => {
    setRoleState(r);
    try {
      const secure =
        typeof window !== "undefined" && window.location.protocol === "https:"
          ? ";secure"
          : "";
      document.cookie = `panelist_role=${r};path=/;max-age=31536000;samesite=lax${secure}`;
    } catch {}
  }, []);

  const setAdminEnabled = useCallback((v: boolean) => {
    setAdminEnabledState(v);
  }, []);

  return (
    <RoleContext.Provider value={{ role, isAdmin, adminEnabled: isAdmin && adminEnabled, setRole, setAdminEnabled }}>
      {children}
    </RoleContext.Provider>
  );
}
