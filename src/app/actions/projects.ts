"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { publish } from "@/lib/realtime";
import { isUuid } from "@/lib/ids";
import { getDb, schema } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { canManageProject, personalOwner } from "@/lib/access";
import { notifyInApp } from "@/lib/notifications";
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

/** Project details, members or archive state changed: refresh everyone's sidebar and pages. */
async function announce() {
  const me = await requireUser();
  publish({ scope: "workspace", actorId: me.id, actorName: me.name });
}

async function requireProjectManager(projectId: string) {
  const user = await requireUser();
  if (!isUuid(projectId) || !canManageProject(user, projectId)) {
    throw new Error("You don't have permission to manage this project.");
  }
  return user;
}

export async function updateProjectAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  await requireProjectManager(id);
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  getDb().update(schema.projects).set(parsed.data).where(eq(schema.projects.id, id)).run();
  revalidatePath("/projects", "layout");
  void announce();
  return { ok: true, message: "Project updated." };
}

export async function setProjectArchivedAction(id: string, archived: boolean) {
  const me = await requireAdmin();
  const db = getDb();
  if (personalOwner(id) !== null) throw new Error("Personal task lists can't be archived.");
  db.update(schema.projects).set({ archived }).where(eq(schema.projects.id, id)).run();
  db.insert(schema.activity).values({ projectId: id, userId: me.id, type: archived ? "project.archived" : "project.restored" }).run();
  revalidatePath("/", "layout");
  void announce();
}

/** Only archived projects can be deleted, so nothing is lost by accident. */
export async function deleteProjectAction(id: string) {
  await requireAdmin();
  const db = getDb();
  const project = db.select({ archived: schema.projects.archived, personal: schema.projects.personalOwnerId }).from(schema.projects).where(eq(schema.projects.id, id)).get();
  if (!project) return;
  if (project.personal) throw new Error("Personal task lists can't be deleted.");
  if (!project.archived) throw new Error("Archive the project before deleting it.");
  db.delete(schema.projects).where(eq(schema.projects.id, id)).run();
  revalidatePath("/", "layout");
  void announce();
}

const roleSchema = z.enum(["admin", "member"]);

export async function addMemberAction(projectId: string, userId: number, role: "admin" | "member" = "member") {
  const me = await requireProjectManager(projectId);
  const r = roleSchema.parse(role);
  const db = getDb();
  const target = db.select({ id: schema.users.id }).from(schema.users)
    .where(and(eq(schema.users.id, userId), eq(schema.users.active, true))).get();
  if (!target) throw new Error("That user doesn't exist or is disabled.");
  const added = db.insert(schema.projectMembers).values({ projectId, userId, role: r }).onConflictDoNothing().run().changes;
  if (added) notifyInApp([userId], me, { type: "project.added", projectId, data: { role: r } });
  revalidatePath("/", "layout");
  void announce();
}

export async function setMemberRoleAction(projectId: string, userId: number, role: "admin" | "member") {
  const me = await requireProjectManager(projectId);
  const r = roleSchema.parse(role);
  const changed = getDb().update(schema.projectMembers)
    .set({ role: r })
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId), ne(schema.projectMembers.role, r)))
    .run().changes;
  if (changed) notifyInApp([userId], me, { type: "project.role", projectId, data: { role: r } });
  revalidatePath("/", "layout");
  void announce();
}

export async function removeMemberAction(projectId: string, userId: number) {
  await requireProjectManager(projectId);
  getDb().delete(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)))
    .run();
  revalidatePath("/", "layout");
  void announce();
}
