"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";

const EVENT_TYPES = [
  { value: "all", label: "All types" },
  { value: "hackathon", label: "Hackathon" },
  { value: "conference", label: "Conference" },
  { value: "competition", label: "Competition" },
];

const EVENT_STATUSES = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "live", label: "Live" },
  { value: "draft", label: "Draft" },
  { value: "judging", label: "Judging" },
  { value: "results", label: "Results" },
  { value: "certificates", label: "Certificates" },
];

export function EventFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const q = searchParams.get("q") ?? "";
  const type = searchParams.get("type") ?? "all";
  const status = searchParams.get("status") ?? "all";

  const updateParams = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "all") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      startTransition(() => {
        router.replace(`/events?${params.toString()}`);
      });
    },
    [router, searchParams, startTransition],
  );

  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <Input
        placeholder="Search events..."
        defaultValue={q}
        onChange={(e) => updateParams("q", e.target.value)}
        className="sm:max-w-xs"
        aria-label="Search events"
      />
      <Select value={type} onValueChange={(v) => updateParams("type", v ?? "all")}>
        <SelectTrigger className="sm:w-[160px]" aria-label="Filter by type" />
        <SelectContent>
          {EVENT_TYPES.map((t) => (
            <SelectItem key={t.value} value={t.value} label={t.label} />
          ))}
        </SelectContent>
      </Select>
      <Select value={status} onValueChange={(v) => updateParams("status", v ?? "all")}>
        <SelectTrigger className="sm:w-[160px]" aria-label="Filter by status" />
        <SelectContent>
          {EVENT_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value} label={s.label} />
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
