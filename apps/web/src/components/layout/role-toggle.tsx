"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRole } from "./role-provider";
import { ROLES } from "@/lib/role";

export function RoleToggle() {
  const { role, setRole } = useRole();

  return (
    <Select
      value={role}
      onValueChange={(value) => {
        if (value) setRole(value as typeof role);
      }}
    >
      <SelectTrigger className="w-[130px] h-8 text-xs capitalize">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((r) => (
          <SelectItem key={r.value} value={r.value} label={r.label} className="text-xs">
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
