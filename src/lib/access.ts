import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { SessionUser } from "./auth";

/** Project ids the user may see. Admins see every project. */
export function visibleProjectIds(user: SessionUser): number[] | "all" {
  if (user.role === "admin") return "all";
  return getDb()
    .select({ id: schema.projectMembers.projectId })
    .from(schema.projectMembers)
    .where(eq(schema.projectMembers.userId, user.id))
    .all()
    .map((r) => r.id);
}

export function canSeeProject(user: SessionUser, projectId: number) {
  const ids = visibleProjectIds(user);
  return ids === "all" || ids.includes(projectId);
}

export function listVisibleProjects(user: SessionUser) {
  const db = getDb();
  const ids = visibleProjectIds(user);
  if (ids !== "all" && ids.length === 0) return [];
  const memberCount = sql<number>`(select count(*) from project_members pm where pm.project_id = ${schema.projects.id})`;
  const taskCount = sql<number>`(select count(*) from tasks t where t.project_id = ${schema.projects.id})`;
  return db
    .select({
      id: schema.projects.id,
      name: schema.projects.name,
      description: schema.projects.description,
      color: schema.projects.color,
      icon: schema.projects.icon,
      archived: schema.projects.archived,
      createdAt: schema.projects.createdAt,
      memberCount,
      taskCount,
    })
    .from(schema.projects)
    .where(
      ids === "all"
        ? undefined
        : and(inArray(schema.projects.id, ids)),
    )
    .orderBy(asc(schema.projects.archived), asc(schema.projects.name))
    .all();
}

/** Workspace admins, plus anyone with the Project admin role on this project. */
export function canManageProject(user: SessionUser, projectId: number) {
  if (user.role === "admin") return true;
  const row = getDb()
    .select({ role: schema.projectMembers.role })
    .from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, user.id)))
    .get();
  return row?.role === "admin";
}
