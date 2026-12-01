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
    name: formData.get("name") as string,
    displayName: formData.get("displayName") as string,
    handle: formData.get("handle") as string,
    city: formData.get("city") as string,
    headline: formData.get("headline") as string,
    bio: formData.get("bio") as string,
    skills: formData.get("skills") as string,
    links: {
      website: formData.get("link_website") as string,
      linkedin: formData.get("link_linkedin") as string,
      github: formData.get("link_github") as string,
      twitter: formData.get("link_twitter") as string,
      orcid: formData.get("link_orcid") as string,
    },
  };

  const parsed = updateProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { name, displayName, handle, city, headline, bio, skills, links } = parsed.data;

  if (handle) {
    const existing = await prisma.user.findUnique({
      where: { handle },
      select: { id: true },
    });
    if (existing && existing.id !== authUser.id) {
      return { error: "That handle is already taken" };
    }
  }

  await prisma.user.update({
    where: { id: authUser.id },
    data: {
      name,
      displayName: displayName || null,
      handle: handle || null,
      city: city || null,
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
    },
    update: {
      headline: headline || null,
      bio: bio || null,
      skills: skills ? skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
      links: links ?? {},
    },
  });

  revalidatePath("/settings");
  return { success: true };
}
