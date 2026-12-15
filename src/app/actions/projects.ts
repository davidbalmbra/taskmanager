"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { COLOR_NAMES } from "@/lib/colors";
import type { FormState } from "./auth";

const projectSchema = z.object({
  name: z.string().trim().min(1, "Give the project a name").max(80),
  description: z.string().trim().max(2000).default(""),
  color: z.enum(COLOR_NAMES as [string, ...string[]]),
  // Any Lucide icon name; unknown names fall back to a folder when shown.
  icon: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Pick an icon").max(64),
});

export async function createProjectAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const p = db.insert(schema.projects)
    .values({ ...parsed.data, createdById: me.id })
    .returning({ id: schema.projects.id })
    .get();
  db.insert(schema.activity).values({ projectId: p.id, userId: me.id, type: "project.created" }).run();
  revalidatePath("/projects");
  redirect(`/projects/${p.id}`);
}

export async function updateProjectAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = Number(form.get("id"));
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  getDb().update(schema.projects).set(parsed.data).where(eq(schema.projects.id, id)).run();
  revalidatePath("/projects", "layout");
  return { ok: true, message: "Project updated." };
}

export async function setProjectArchivedAction(id: number, archived: boolean) {
  await requireAdmin();
  getDb().update(schema.projects).set({ archived }).where(eq(schema.projects.id, id)).run();
  revalidatePath("/projects", "layout");
}

export async function deleteProjectAction(id: number) {
  await requireAdmin();
  getDb().delete(schema.projects).where(eq(schema.projects.id, id)).run();
  revalidatePath("/projects", "layout");
  redirect("/projects");
}

export async function addMemberAction(projectId: number, userId: number) {
  await requireAdmin();
  getDb().insert(schema.projectMembers).values({ projectId, userId }).onConflictDoNothing().run();
  revalidatePath(`/projects/${projectId}`);
}

export async function removeMemberAction(projectId: number, userId: number) {
  await requireAdmin();
  getDb().delete(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)))
    .run();
  revalidatePath(`/projects/${projectId}`);
}
