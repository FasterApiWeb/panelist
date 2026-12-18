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
import { createEvent, type EventState } from "@/lib/actions/events";

function getMinDateTime() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export function CreateEventForm() {
  const [state, formAction, isPending] = useActionState(createEvent, {} as EventState);

  const minDateTime = getMinDateTime();

  return (
    <form action={formAction} className="space-y-6">
      {state.error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </div>
      )}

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
                <SelectItem value="hackathon" label="Hackathon">Hackathon</SelectItem>
                <SelectItem value="conference" label="Conference">Conference</SelectItem>
                <SelectItem value="competition" label="Competition">Competition</SelectItem>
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
                min={minDateTime}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endsAt">End Date &amp; Time</Label>
              <Input
                id="endsAt"
                name="endsAt"
                type="datetime-local"
                min={minDateTime}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="timezone">Time Zone</Label>
            <Select name="timezone" defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="America/New_York" label="Eastern (ET)">Eastern (ET)</SelectItem>
                <SelectItem value="America/Chicago" label="Central (CT)">Central (CT)</SelectItem>
                <SelectItem value="America/Denver" label="Mountain (MT)">Mountain (MT)</SelectItem>
                <SelectItem value="America/Los_Angeles" label="Pacific (PT)">Pacific (PT)</SelectItem>
                <SelectItem value="America/Anchorage" label="Alaska (AKT)">Alaska (AKT)</SelectItem>
                <SelectItem value="Pacific/Honolulu" label="Hawaii (HT)">Hawaii (HT)</SelectItem>
                <SelectItem value="America/Phoenix" label="Arizona (MST)">Arizona (MST)</SelectItem>
                <SelectItem value="America/Toronto" label="Toronto (ET)">Toronto (ET)</SelectItem>
                <SelectItem value="America/Vancouver" label="Vancouver (PT)">Vancouver (PT)</SelectItem>
                <SelectItem value="America/Sao_Paulo" label="São Paulo (BRT)">São Paulo (BRT)</SelectItem>
                <SelectItem value="America/Mexico_City" label="Mexico City (CST)">Mexico City (CST)</SelectItem>
                <SelectItem value="Europe/London" label="London (GMT/BST)">London (GMT/BST)</SelectItem>
                <SelectItem value="Europe/Paris" label="Paris (CET)">Paris (CET)</SelectItem>
                <SelectItem value="Europe/Berlin" label="Berlin (CET)">Berlin (CET)</SelectItem>
                <SelectItem value="Europe/Amsterdam" label="Amsterdam (CET)">Amsterdam (CET)</SelectItem>
                <SelectItem value="Europe/Madrid" label="Madrid (CET)">Madrid (CET)</SelectItem>
                <SelectItem value="Europe/Rome" label="Rome (CET)">Rome (CET)</SelectItem>
                <SelectItem value="Europe/Zurich" label="Zurich (CET)">Zurich (CET)</SelectItem>
                <SelectItem value="Europe/Stockholm" label="Stockholm (CET)">Stockholm (CET)</SelectItem>
                <SelectItem value="Europe/Helsinki" label="Helsinki (EET)">Helsinki (EET)</SelectItem>
                <SelectItem value="Europe/Istanbul" label="Istanbul (TRT)">Istanbul (TRT)</SelectItem>
                <SelectItem value="Europe/Moscow" label="Moscow (MSK)">Moscow (MSK)</SelectItem>
                <SelectItem value="Asia/Dubai" label="Dubai (GST)">Dubai (GST)</SelectItem>
                <SelectItem value="Asia/Kolkata" label="India (IST)">India (IST)</SelectItem>
                <SelectItem value="Asia/Singapore" label="Singapore (SGT)">Singapore (SGT)</SelectItem>
                <SelectItem value="Asia/Hong_Kong" label="Hong Kong (HKT)">Hong Kong (HKT)</SelectItem>
                <SelectItem value="Asia/Shanghai" label="Shanghai (CST)">Shanghai (CST)</SelectItem>
                <SelectItem value="Asia/Tokyo" label="Tokyo (JST)">Tokyo (JST)</SelectItem>
                <SelectItem value="Asia/Seoul" label="Seoul (KST)">Seoul (KST)</SelectItem>
                <SelectItem value="Australia/Sydney" label="Sydney (AEST)">Sydney (AEST)</SelectItem>
                <SelectItem value="Australia/Melbourne" label="Melbourne (AEST)">Melbourne (AEST)</SelectItem>
                <SelectItem value="Pacific/Auckland" label="Auckland (NZST)">Auckland (NZST)</SelectItem>
                <SelectItem value="UTC" label="UTC">UTC</SelectItem>
              </SelectContent>
            </Select>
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

          <div className="space-y-1.5">
            <Label htmlFor="zoomLink">Meeting / Zoom Link</Label>
            <Input
              id="zoomLink"
              name="zoomLink"
              type="url"
              placeholder="https://zoom.us/j/123456789"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="parkingInfo">Parking Information</Label>
            <Textarea
              id="parkingInfo"
              name="parkingInfo"
              placeholder="Parking available at Lot B, $5/day. Street parking free after 6pm."
              rows={2}
              maxLength={1000}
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
              <SelectItem value="public" label="Public — anyone can find it">
                Public — anyone can find it
              </SelectItem>
              <SelectItem value="invite_only" label="Invite only — share the link">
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
