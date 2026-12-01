"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

const submissionSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  repoUrl: z.string().url().or(z.literal("")).optional(),
  demoUrl: z.string().url().or(z.literal("")).optional(),
  videoUrl: z.string().url().or(z.literal("")).optional(),
  trackIds: z.array(z.string().uuid()).min(1, "Select at least one track"),
});

export async function createSubmission(
  eventId: string,
  formData: FormData
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, slug: true, status: true, lateSubmissionsOk: true },
  });
  if (!event) return { error: "Event not found" };

  const acceptingSubmissions = ["live", "grace_time"].includes(event.status);
  const isLate = event.status === "grace_time";

  if (!acceptingSubmissions && !(event.status === "submissions_closed" && event.lateSubmissionsOk)) {
    return { error: "Event is not accepting submissions" };
  }

  const team = await prisma.team.findFirst({
    where: {
      eventId,
      members: { some: { userId: dbUser.id } },
    },
    include: { _count: { select: { submissions: true } } },
  });
  if (!team) return { error: "Must be on a team to submit" };

  const existingSub = await prisma.submission.findFirst({
    where: { teamId: team.id, eventId },
  });
  if (existingSub) return { error: "Team already has a submission. Edit the existing one." };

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

  const submission = await prisma.submission.create({
    data: {
      teamId: team.id,
      eventId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      repoUrl: parsed.data.repoUrl || null,
      demoUrl: parsed.data.demoUrl || null,
      videoUrl: parsed.data.videoUrl || null,
      stage: "submitted",
      submittedAt: new Date(),
      isLate: isLate || event.status === "submissions_closed",
      submissionTracks: {
        create: parsed.data.trackIds.map((trackId) => ({ trackId })),
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: dbUser.id,
      eventId,
      entity: "submission",
      entityId: submission.id,
      action: "submitted",
      after: { title: submission.title, isLate: submission.isLate },
    },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: submission.id };
}

export async function updateSubmission(
  submissionId: string,
  formData: FormData
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      team: { include: { members: { select: { userId: true } } } },
      event: { select: { slug: true, status: true } },
    },
  });
  if (!submission) return { error: "Submission not found" };

  const isMember = submission.team.members.some((m) => m.userId === dbUser.id);
  if (!isMember) return { error: "Not a team member" };

  const editable = ["live", "grace_time"].includes(submission.event.status);
  if (!editable) return { error: "Submissions are locked" };

  await prisma.submission.update({
    where: { id: submissionId },
    data: {
      title: (formData.get("title") as string) || submission.title,
      description: (formData.get("description") as string) || submission.description,
      repoUrl: (formData.get("repoUrl") as string) || submission.repoUrl,
      demoUrl: (formData.get("demoUrl") as string) || submission.demoUrl,
      videoUrl: (formData.get("videoUrl") as string) || submission.videoUrl,
    },
  });

  revalidatePath(`/events/${submission.event.slug}`);
  return { success: true };
}
