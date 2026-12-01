"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

const createEventSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(["hackathon", "conference", "competition"]),
  description: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  timezone: z.string().default("UTC"),
  location: z.string().optional(),
  isOnline: z.boolean().default(false),
  visibility: z.enum(["public", "invite_only"]).default("public"),
  topics: z.array(z.string()).default([]),
  fields: z.array(z.string()).default([]),
});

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

export async function createEvent(formData: FormData) {
  const user = await requireUser();

  const raw = {
    name: formData.get("name") as string,
    type: formData.get("type") as string,
    description: formData.get("description") as string,
    startsAt: formData.get("startsAt") as string,
    endsAt: formData.get("endsAt") as string,
    timezone: (formData.get("timezone") as string) || "UTC",
    location: formData.get("location") as string,
    isOnline: formData.get("isOnline") === "true",
    visibility: (formData.get("visibility") as string) || "public",
    topics: [],
    fields: [],
  };

  const parsed = createEventSchema.parse(raw);
  const slug = await uniqueSlug(parsed.name);

  const dbUser = await prisma.user.upsert({
    where: { id: user.id },
    update: { email: user.email! },
    create: {
      id: user.id,
      email: user.email!,
      name: user.user_metadata?.name,
      avatarUrl: user.user_metadata?.avatar_url,
    },
  });

  const event = await prisma.event.create({
    data: {
      ownerId: dbUser.id,
      name: parsed.name,
      slug,
      type: parsed.type as "hackathon" | "conference" | "competition",
      description: parsed.description,
      startsAt: parsed.startsAt ? new Date(parsed.startsAt) : null,
      endsAt: parsed.endsAt ? new Date(parsed.endsAt) : null,
      timezone: parsed.timezone,
      location: parsed.location,
      isOnline: parsed.isOnline,
      visibility: parsed.visibility as "public" | "invite_only",
      topics: parsed.topics,
      fields: parsed.fields,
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
  redirect(`/events/${slug}/manage`);
}
