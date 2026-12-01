import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { CreateEventForm } from "@/components/events/create-event-form";

export const metadata: Metadata = {
  title: "Create Event",
};

async function NewEventContent() {
  await requireUser();

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Create Event</h1>
        <p className="text-muted-foreground">
          Set up a hackathon, conference, or competition
        </p>
      </div>
      <CreateEventForm />
    </div>
  );
}

export default function NewEventPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading...
        </div>
      }
    >
      <NewEventContent />
    </Suspense>
  );
}
