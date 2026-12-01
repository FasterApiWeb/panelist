"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

export type EventState = { error?: string; success?: boolean };

const createEventSchema = z
  .object({
    name: z.string().min(1, "Event name is required").max(200),
    type: z.enum(["hackathon", "conference", "competition"]),
    description: z.string().optional(),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    timezone: z.string().default("UTC"),
    location: z.string().optional(),
    zoomLink: z.string().url("Invalid URL for zoom link").or(z.literal("")).optional(),
    parkingInfo: z.string().max(1000).optional(),
    isOnline: z.boolean().default(false),
    visibility: z.enum(["public", "invite_only"]).default("public"),
    topics: z.array(z.string()).default([]),
    fields: z.array(z.string()).default([]),
  })
  .refine(
    (data) => {
      if (data.startsAt) {
        return new Date(data.startsAt) > new Date();
      }
      return true;
    },
    { message: "Start date must be in the future", path: ["startsAt"] }
  )
  .refine(
    (data) => {
      if (data.endsAt) {
        return new Date(data.endsAt) > new Date();
      }
      return true;
    },
    { message: "End date must be in the future", path: ["endsAt"] }
  )
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.endsAt) > new Date(data.startsAt);
      }
      return true;
    },
    { message: "End date must be after start date", path: ["endsAt"] }
  );

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .trim()
    .replace(/^-|-$/g, "");
}

async function uniqueSlug(base: string): Promise<string> {
  let slug = slugify(base);
  let attempt = 0;
  while (true) {
    const candidate = attempt === 0 ? slug : `${slug}-${attempt}`;
    const existing = await prisma.event.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    attempt++;
  }
}

export async function createEvent(
  _prev: EventState,
  formData: FormData
): Promise<EventState> {
  const user = await requireUser();

  const raw = {
    name: formData.get("name") as string,
    type: formData.get("type") as string,
    description: formData.get("description") as string,
    startsAt: formData.get("startsAt") as string,
    endsAt: formData.get("endsAt") as string,
    timezone: (formData.get("timezone") as string) || "UTC",
    location: formData.get("location") as string,
    zoomLink: formData.get("zoomLink") as string,
    parkingInfo: formData.get("parkingInfo") as string,
    isOnline: formData.get("isOnline") === "true",
    visibility: (formData.get("visibility") as string) || "public",
    topics: [],
    fields: [],
  };

  const parsed = createEventSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const data = parsed.data;
  const slug = await uniqueSlug(data.name);
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.create({
    data: {
      ownerId: dbUser.id,
      name: data.name,
      slug,
      type: data.type as "hackathon" | "conference" | "competition",
      description: data.description,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
      endsAt: data.endsAt ? new Date(data.endsAt) : null,
      timezone: data.timezone,
      location: data.location,
      zoomLink: data.zoomLink || null,
      parkingInfo: data.parkingInfo || null,
      isOnline: data.isOnline,
      visibility: data.visibility as "public" | "invite_only",
      topics: data.topics,
      fields: data.fields,
    },
  });

  await prisma.eventRole.create({
    data: {
      eventId: event.id,
      userId: dbUser.id,
      role: "organizer",
      status: "accepted",
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: dbUser.id,
      eventId: event.id,
      entity: "event",
      entityId: event.id,
      action: "created",
      after: { name: event.name, type: event.type },
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/events");
  redirect(`/events/${slug}`);
}

export async function deleteEvent(eventId: string): Promise<EventState> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, ownerId: true, status: true, name: true },
  });

  if (!event) return { error: "Event not found" };
  if (event.ownerId !== dbUser.id && !dbUser.isAdmin) return { error: "Not authorized" };
  if (event.status !== "draft") return { error: "Only draft events can be deleted" };

  await prisma.auditLog.create({
    data: {
      actorId: dbUser.id,
      eventId: event.id,
      entity: "event",
      entityId: event.id,
      action: "deleted",
      before: { name: event.name },
    },
  });

  await prisma.event.update({
    where: { id: event.id },
    data: { deletedAt: new Date() },
  });

  revalidatePath("/dashboard");
  revalidatePath("/events");
  redirect("/events");
}

export async function restoreEvent(eventId: string): Promise<EventState> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!dbUser.isAdmin) return { error: "Not authorized" };

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, name: true, deletedAt: true },
  });

  if (!event) return { error: "Event not found" };
  if (!event.deletedAt) return { error: "Event is not deleted" };

  await prisma.auditLog.create({
    data: {
      actorId: dbUser.id,
      eventId: event.id,
      entity: "event",
      entityId: event.id,
      action: "restored",
      before: { deletedAt: event.deletedAt },
    },
  });

  await prisma.event.update({
    where: { id: event.id },
    data: { deletedAt: null },
  });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/events");
  return { success: true };
}
