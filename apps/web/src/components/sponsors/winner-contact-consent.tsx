"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateWinnerContactConsent } from "@/lib/actions/submissions";
import {
  parseSubmissionConsentFlags,
  type PreferredContactMethod,
} from "@/lib/sponsors";

export function WinnerContactConsent({
  submissionId,
  initialConsentFlags,
}: {
  submissionId: string;
  initialConsentFlags?: unknown;
}) {
  const initial = parseSubmissionConsentFlags(initialConsentFlags);
  const [consent, setConsent] = useState<boolean>(initial.sponsorContactConsent);
  const [method, setMethod] = useState<PreferredContactMethod>(
    initial.preferredContactMethod ?? "handle_profile",
  );
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSave() {
    setError(null);
    setSavedMsg(null);
    startTransition(async () => {
      const result = await updateWinnerContactConsent(submissionId, {
        sponsorContactConsent: consent,
        preferredContactMethod: consent ? method : null,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      const msg = consent
        ? "Winner contact consent saved."
        : "Winner contact consent disabled.";
      setSavedMsg(msg);
      toast.success(msg);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-md border p-4 bg-muted/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-medium">Winner Sponsor Contact Consent</h3>
          <p className="text-xs text-muted-foreground">
            Default off and revocable at any time. Only confirmed event sponsors can
            view your chosen contact method if your submission wins a prize after
            results are published.
          </p>
        </div>
        <Badge variant={consent ? "default" : "secondary"} className="text-xs">
          {consent ? "Opted In" : "Opted Out"}
        </Badge>
      </div>

      <div className="flex items-start gap-2.5">
        <Checkbox
          id={`winner-consent-${submissionId}`}
          checked={consent}
          onCheckedChange={(checked) => {
            setConsent(Boolean(checked));
            setSavedMsg(null);
          }}
          disabled={isPending}
        />
        <Label
          htmlFor={`winner-consent-${submissionId}`}
          className="text-sm font-normal leading-snug cursor-pointer"
        >
          Allow confirmed event sponsors to contact our team if we win
        </Label>
      </div>

      {consent && (
        <div className="space-y-1.5 pl-6">
          <Label htmlFor={`contact-method-${submissionId}`} className="text-xs">
            Preferred Contact Method
          </Label>
          <Select
            value={method}
            onValueChange={(value) => {
              if (value === "email" || value === "handle_profile") {
                setMethod(value);
                setSavedMsg(null);
              }
            }}
            disabled={isPending}
          >
            <SelectTrigger id={`contact-method-${submissionId}`} className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="handle_profile" label="Panelist Profile & Handle">
                Panelist Profile &amp; Handle
              </SelectItem>
              <SelectItem value="email" label="Team Member Email">
                Team Member Email
              </SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {method === "email"
              ? "Shares team members' email addresses, display names, and @handles."
              : "Shares display names and @handles only (email addresses stay hidden)."}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {savedMsg && (
        <p role="status" className="text-xs text-green-700 dark:text-green-400">
          {savedMsg}
        </p>
      )}

      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={handleSave}
        >
          {isPending ? "Saving..." : "Save Contact Preferences"}
        </Button>
      </div>
    </div>
  );
}
