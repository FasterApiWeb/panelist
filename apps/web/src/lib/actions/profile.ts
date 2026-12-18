"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@panelist/db";
import { requireUser } from "@/lib/auth";
import { updateProfileSchema } from "@/lib/validation";

export type ProfileState = { error?: string; success?: boolean };

export async function updateProfile(
  _prev: ProfileState,
  formData: FormData
): Promise<ProfileState> {
  const authUser = await requireUser();

  const raw = {
    name: (formData.get("name") as string) ?? "",
    displayName: (formData.get("displayName") as string) ?? undefined,
    handle: (formData.get("handle") as string) ?? undefined,
    city: (formData.get("city") as string) ?? undefined,
    headline: (formData.get("headline") as string) ?? undefined,
    bio: (formData.get("bio") as string) ?? undefined,
    skills: (formData.get("skills") as string) ?? undefined,
    visibility: (formData.get("visibility") as string) || undefined,
    links: {
      website: (formData.get("link_website") as string) ?? undefined,
      linkedin: (formData.get("link_linkedin") as string) ?? undefined,
      github: (formData.get("link_github") as string) ?? undefined,
      twitter: (formData.get("link_twitter") as string) ?? undefined,
      orcid: (formData.get("link_orcid") as string) ?? undefined,
    },
  };

  const parsed = updateProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { name, displayName, handle, city, headline, bio, skills, visibility, links } =
    parsed.data;

  const currentUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { handle: true, attested18PlusAt: true },
  });

  if (handle) {
    const existing = await prisma.user.findUnique({
      where: { handle },
      select: { id: true },
    });
    if (existing && existing.id !== authUser.id) {
      return { error: "That handle is already taken" };
    }
  }

  const wantsAttestation = formData.get("attested18Plus") === "true";

  await prisma.user.update({
    where: { id: authUser.id },
    data: {
      name,
      displayName: displayName || null,
      handle: handle || null,
      city: city || null,
      ...(!currentUser?.attested18PlusAt && wantsAttestation
        ? { attested18PlusAt: new Date() }
        : {}),
    },
  });

  await prisma.profile.upsert({
    where: { userId: authUser.id },
    create: {
      userId: authUser.id,
      headline: headline || null,
      bio: bio || null,
      skills: skills ? skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
      links: links ?? {},
      ...(visibility ? { visibility } : {}),
    },
    update: {
      headline: headline || null,
      bio: bio || null,
      skills: skills ? skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
      links: links ?? {},
      ...(visibility ? { visibility } : {}),
    },
  });

  revalidatePath("/settings");
  if (handle) revalidatePath(`/u/${handle}`);
  if (currentUser?.handle && currentUser.handle !== handle) {
    revalidatePath(`/u/${currentUser.handle}`);
  }
  return { success: true };
}
