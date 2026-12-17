"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import {
  submissionSchema,
  updateSubmissionSchema,
  uuidSchema,
} from "@/lib/validation";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

export async function createSubmission(
  eventId: string,
  formData: FormData,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedEventId = uuidSchema.safeParse(eventId);
  if (!parsedEventId.success) return { error: parsedEventId.error.issues[0].message };

  const event = await prisma.event.findUnique({
    where: { id: parsedEventId.data, deletedAt: null },
    select: { id: true, slug: true, status: true, lateSubmissionsOk: true },
  });
  if (!event) return { error: "Event not found" };

  const acceptingSubmissions = ["live", "grace_time"].includes(event.status);
  const isLate = event.status === "grace_time";

  if (
    !acceptingSubmissions &&
    !(event.status === "submissions_closed" && event.lateSubmissionsOk)
  ) {
    return { error: "Event is not accepting submissions" };
  }

  const team = await prisma.team.findFirst({
    where: {
      eventId: event.id,
      members: { some: { userId: dbUser.id } },
    },
    include: { _count: { select: { submissions: true } } },
  });
  if (!team) return { error: "Must be on a team to submit" };

  const existingSub = await prisma.submission.findFirst({
    where: { teamId: team.id, eventId: event.id },
  });
  if (existingSub) {
    return { error: "Team already has a submission. Edit the existing one." };
  }

  const trackIdsRaw = formData.getAll("trackIds") as string[];
  const parsed = submissionSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    repoUrl: formData.get("repoUrl") || undefined,
    demoUrl: formData.get("demoUrl") || undefined,
    videoUrl: formData.get("videoUrl") || undefined,
    trackIds: trackIdsRaw,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const uniqueTrackIds = [...new Set(parsed.data.trackIds)];
  const validTrackCount = await prisma.track.count({
    where: { id: { in: uniqueTrackIds }, eventId: event.id },
  });
  if (validTrackCount !== uniqueTrackIds.length) {
    return { error: "One or more selected tracks do not belong to this event" };
  }

  const submission = await prisma.submission.create({
    data: {
      teamId: team.id,
      eventId: event.id,
      title: parsed.data.title,
      description: parsed.data.description || null,
      repoUrl: parsed.data.repoUrl || null,
      demoUrl: parsed.data.demoUrl || null,
      videoUrl: parsed.data.videoUrl || null,
      stage: "submitted",
      submittedAt: new Date(),
      isLate: isLate || event.status === "submissions_closed",
      submissionTracks: {
        create: uniqueTrackIds.map((trackId) => ({ trackId })),
      },
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "submission",
    entityId: submission.id,
    action: "submitted",
    after: { title: submission.title, isLate: submission.isLate },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: submission.id };
}

export async function updateSubmission(
  submissionId: string,
  formData: FormData,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedSubId = uuidSchema.safeParse(submissionId);
  if (!parsedSubId.success) return { error: parsedSubId.error.issues[0].message };

  const submission = await prisma.submission.findUnique({
    where: { id: parsedSubId.data },
    include: {
      team: { include: { members: { select: { userId: true } } } },
      event: { select: { id: true, slug: true, status: true, deletedAt: true } },
    },
  });
  if (!submission || submission.event.deletedAt !== null) {
    return { error: "Submission not found" };
  }

  const isMember = submission.team.members.some((m) => m.userId === dbUser.id);
  if (!isMember) return { error: "Not a team member" };

  const editable = ["live", "grace_time"].includes(submission.event.status);
  if (!editable) return { error: "Submissions are locked" };

  const parsed = updateSubmissionSchema.safeParse({
    title: formData.get("title") ?? submission.title,
    description: formData.get("description") ?? undefined,
    repoUrl: formData.get("repoUrl") ?? undefined,
    demoUrl: formData.get("demoUrl") ?? undefined,
    videoUrl: formData.get("videoUrl") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      title: parsed.data.title,
      description:
        formData.has("description")
          ? parsed.data.description?.trim() || null
          : submission.description,
      repoUrl:
        formData.has("repoUrl")
          ? parsed.data.repoUrl || null
          : submission.repoUrl,
      demoUrl:
        formData.has("demoUrl")
          ? parsed.data.demoUrl || null
          : submission.demoUrl,
      videoUrl:
        formData.has("videoUrl")
          ? parsed.data.videoUrl || null
          : submission.videoUrl,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: submission.event.id,
    entity: "submission",
    entityId: submission.id,
    action: "updated",
    after: { title: parsed.data.title },
  });

  revalidatePath(`/events/${submission.event.slug}`);
  return { success: true };
}
