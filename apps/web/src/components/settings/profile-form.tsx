"use client";

import { useActionState, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { updateProfile, type ProfileState } from "@/lib/actions/profile";

interface ProfileFormProps {
  user: {
    name: string;
    displayName: string;
    handle: string;
    email: string;
    city: string;
    headline: string;
    bio: string;
    skills: string;
    visibility?: "public" | "private";
    attested18Plus?: boolean;
    links: {
      website: string;
      linkedin: string;
      github: string;
      twitter: string;
      orcid: string;
    };
  };
}

export function ProfileForm({ user }: ProfileFormProps) {
  const [state, action, pending] = useActionState(updateProfile, {} as ProfileState);
  const [visibility, setVisibility] = useState<"public" | "private">(
    user.visibility ?? "public",
  );
  const [attested18Plus, setAttested18Plus] = useState<boolean>(
    Boolean(user.attested18Plus),
  );
  const [handleStatus, setHandleStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  function checkHandle(value: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!value || value.length < 3) {
      setHandleStatus("idle");
      return;
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
      setHandleStatus("idle");
      return;
    }
    if (value === user.handle) {
      setHandleStatus("idle");
      return;
    }

    setHandleStatus("checking");
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/handle-check?handle=${encodeURIComponent(value)}`);
        const data = await res.json();
        setHandleStatus(data.available ? "available" : "taken");
      } catch {
        setHandleStatus("idle");
      }
    }, 400);
  }

  return (
    <form action={action} className="space-y-6">
      {state.error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="rounded-md border border-green-500/50 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400">
          Profile updated successfully
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Basic Info</CardTitle>
          <CardDescription>Your public identity on Panelist</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Full Name</Label>
            <Input
              id="name"
              name="name"
              defaultValue={user.name}
              placeholder="Your full legal name"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="displayName">Display Name</Label>
            <Input
              id="displayName"
              name="displayName"
              defaultValue={user.displayName}
              placeholder="How you want to appear on Panelist (optional)"
            />
            <p className="text-xs text-muted-foreground">
              If not set, your full name will be used
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="handle">Handle</Label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted-foreground">panelist.dev/u/</span>
              <Input
                id="handle"
                name="handle"
                defaultValue={user.handle}
                placeholder="yourhandle"
                className="flex-1"
                onChange={(e) => checkHandle(e.target.value)}
              />
            </div>
            {handleStatus === "checking" && (
              <p className="text-xs text-muted-foreground">Checking availability...</p>
            )}
            {handleStatus === "available" && (
              <p className="text-xs text-green-600 dark:text-green-400">Handle is available</p>
            )}
            {handleStatus === "taken" && (
              <p className="text-xs text-destructive">Handle is already taken</p>
            )}
            {handleStatus === "idle" && (
              <p className="text-xs text-muted-foreground">
                Letters, numbers, hyphens, underscores. 3-30 characters.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              value={user.email}
              disabled
              className="bg-muted"
            />
            <p className="text-xs text-muted-foreground">
              Managed by your authentication provider
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="city">City</Label>
            <Input
              id="city"
              name="city"
              defaultValue={user.city}
              placeholder="San Francisco, CA"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Tell others about yourself</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="headline">Headline</Label>
            <Input
              id="headline"
              name="headline"
              defaultValue={user.headline}
              placeholder="ML Engineer @ Acme Corp"
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              name="bio"
              defaultValue={user.bio}
              placeholder="Tell us about your experience with hackathons, judging, and events..."
              rows={4}
              maxLength={2000}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="skills">Skills</Label>
            <Input
              id="skills"
              name="skills"
              defaultValue={user.skills}
              placeholder="React, Machine Learning, Product Design"
            />
            <p className="text-xs text-muted-foreground">
              Comma-separated list of skills
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="visibility">Profile Visibility</Label>
            <input type="hidden" name="visibility" value={visibility} />
            <Select
              value={visibility}
              onValueChange={(value) => {
                if (value === "public" || value === "private") {
                  setVisibility(value);
                }
              }}
            >
              <SelectTrigger id="visibility" className="w-full sm:w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public" label="Public — visible at /u/handle">
                  Public — visible at /u/handle
                </SelectItem>
                <SelectItem value="private" label="Private — hidden from public directory">
                  Private — hidden from public directory
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start gap-2 pt-1">
            <input
              type="hidden"
              name="attested18Plus"
              value={attested18Plus ? "true" : "false"}
            />
            <Checkbox
              id="attested18Plus"
              checked={attested18Plus}
              disabled={Boolean(user.attested18Plus)}
              onCheckedChange={(checked) => setAttested18Plus(checked === true)}
            />
            <Label
              htmlFor="attested18Plus"
              className="text-xs leading-snug text-muted-foreground font-normal cursor-pointer"
            >
              {user.attested18Plus
                ? "18+ age attestation confirmed on this account."
                : "I confirm that I am at least 18 years old."}
            </Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Links</CardTitle>
          <CardDescription>Add your web presence</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="link_website">Website</Label>
            <Input
              id="link_website"
              name="link_website"
              type="url"
              defaultValue={user.links.website}
              placeholder="https://yoursite.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="link_linkedin">LinkedIn</Label>
            <Input
              id="link_linkedin"
              name="link_linkedin"
              type="url"
              defaultValue={user.links.linkedin}
              placeholder="https://linkedin.com/in/yourprofile"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="link_github">GitHub</Label>
            <Input
              id="link_github"
              name="link_github"
              type="url"
              defaultValue={user.links.github}
              placeholder="https://github.com/yourusername"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="link_twitter">Twitter / X</Label>
            <Input
              id="link_twitter"
              name="link_twitter"
              type="url"
              defaultValue={user.links.twitter}
              placeholder="https://twitter.com/yourhandle"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="link_orcid">ORCID</Label>
            <Input
              id="link_orcid"
              name="link_orcid"
              type="url"
              defaultValue={user.links.orcid}
              placeholder="https://orcid.org/0000-0000-0000-0000"
            />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save changes"}
      </Button>
    </form>
  );
}
