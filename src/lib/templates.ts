import "server-only";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import type { SessionUser } from "./auth";
import { canManageProject, canSeeProject, listProjectMembers, personalOwner } from "./access";
import { listStatuses } from "./tasks";
import { PRIORITIES } from "./task-meta";
import type { TemplateInfo } from "./recurring-shared";

/** Task templates: saved task fields per project, to fill the new-task form. */

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name").max(80),
  title: z.string().trim().max(200).default(""),
  description: z.string().max(20000).default(""),
  priority: z.enum(PRIORITIES).default("medium"),
  statusId: z.number().int().nullable().default(null),
  assigneeIds: z.array(z.number().int()).max(50).default([]),
  /** Due this many days after the task is made; null for no due date. */
  dueInDays: z.number().int().min(0, "Due in can't be negative").max(365).nullable().default(null),
});

export type TemplateInput = z.input<typeof templateSchema>;

const ids = (s: string) => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
};

function canEdit(user: SessionUser, t: { projectId: string; createdById: number | null }) {
  return canSeeProject(user, t.projectId) && (t.createdById === user.id || canManageProject(user, t.projectId));
}

export function listTemplates(user: SessionUser, projectId: string): TemplateInfo[] {
  if (!canSeeProject(user, projectId)) return [];
  return getDb()
    .select()
    .from(schema.taskTemplates)
    .where(eq(schema.taskTemplates.projectId, projectId))
    .orderBy(asc(schema.taskTemplates.name))
    .all()
    .map((t) => ({
      id: t.id,
      projectId: t.projectId,
      name: t.name,
      title: t.title,
      description: t.description,
      priority: t.priority,
      statusId: t.statusId,
      assigneeIds: ids(t.assigneeIds),
      dueInDays: t.dueInDays,
      createdById: t.createdById,
      canEdit: canEdit(user, t),
    }));
}

function clean(projectId: string, d: z.output<typeof templateSchema>) {
  const personal = personalOwner(projectId) != null;
  const allowed = new Set(listProjectMembers(projectId).map((m) => m.id));
  const statusOk = d.statusId != null && listStatuses().some((s) => s.id === d.statusId);
  return {
    name: d.name,
    title: d.title,
    description: d.description,
    priority: d.priority,
    statusId: statusOk ? d.statusId : null,
    assigneeIds: JSON.stringify(personal ? [] : [...new Set(d.assigneeIds)].filter((id) => allowed.has(id))),
    dueInDays: d.dueInDays,
  };
}

export function createTemplate(user: SessionUser, projectId: string, input: TemplateInput) {
  if (!canSeeProject(user, projectId)) return { error: "You can't use this project." };
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const row = getDb()
    .insert(schema.taskTemplates)
    .values({ projectId, createdById: user.id, ...clean(projectId, parsed.data) })
    .returning({ id: schema.taskTemplates.id })
    .get();
  return { ok: true as const, id: row.id };
}

export function updateTemplate(user: SessionUser, id: string, input: TemplateInput) {
  const t = getDb().select().from(schema.taskTemplates).where(eq(schema.taskTemplates.id, id)).get();
  if (!t || !canEdit(user, t)) return { error: "Only whoever made this template, or a project admin, can change it." };
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  getDb().update(schema.taskTemplates).set(clean(t.projectId, parsed.data)).where(eq(schema.taskTemplates.id, id)).run();
  return { ok: true as const, projectId: t.projectId };
}

export function deleteTemplate(user: SessionUser, id: string) {
  const t = getDb().select().from(schema.taskTemplates).where(eq(schema.taskTemplates.id, id)).get();
  if (!t || !canEdit(user, t)) return { error: "Only whoever made this template, or a project admin, can delete it." };
  getDb().delete(schema.taskTemplates).where(eq(schema.taskTemplates.id, id)).run();
  return { ok: true as const, projectId: t.projectId };
}
