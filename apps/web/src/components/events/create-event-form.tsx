"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createEvent } from "@/lib/actions/events";

export function CreateEventForm() {
  const [, formAction, isPending] = useActionState(
    async (_prev: unknown, formData: FormData) => {
      await createEvent(formData);
    },
    null
  );

  return (
    <form action={formAction} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Basic Info</CardTitle>
          <CardDescription>Name and type of your event</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Event Name</Label>
            <Input
              id="name"
              name="name"
              placeholder="HackCity 2026"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="type">Event Type</Label>
            <Select name="type" defaultValue="hackathon">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hackathon">Hackathon</SelectItem>
                <SelectItem value="conference">Conference</SelectItem>
                <SelectItem value="competition">Competition</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              placeholder="Tell participants what this event is about..."
              rows={4}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>When &amp; Where</CardTitle>
          <CardDescription>Schedule and location</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="startsAt">Start Date &amp; Time</Label>
              <Input
                id="startsAt"
                name="startsAt"
                type="datetime-local"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endsAt">End Date &amp; Time</Label>
              <Input id="endsAt" name="endsAt" type="datetime-local" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="timezone">Time Zone</Label>
            <Input
              id="timezone"
              name="timezone"
              defaultValue="America/New_York"
              placeholder="America/New_York"
            />
          </div>

          <div className="flex items-center gap-3">
            <Switch id="isOnline" name="isOnline" value="true" />
            <Label htmlFor="isOnline">This is an online event</Label>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="location">Venue / Location</Label>
            <Input
              id="location"
              name="location"
              placeholder="University Hall, Room 200"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Visibility</CardTitle>
        </CardHeader>
        <CardContent>
          <Select name="visibility" defaultValue="public">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="public">Public — anyone can find it</SelectItem>
              <SelectItem value="invite_only">
                Invite only — share the link
              </SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating..." : "Create Event"}
        </Button>
      </div>
    </form>
  );
}
