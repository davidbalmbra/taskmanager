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
  // Workspace admins count as members of every project.
  const memberCount = sql<number>`(select count(*) from users u where u.active = 1 and (u.role = 'admin' or exists (select 1 from project_members pm where pm.project_id = ${schema.projects.id} and pm.user_id = u.id)))`;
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

export type ProjectMember = {
  id: number;
  name: string;
  email: string;
  /** "workspace" = workspace admin, who is always part of every project. */
  projectRole: "admin" | "member" | "workspace";
};

/** Everyone in a project: its explicit members plus all active workspace admins. */
export function listProjectMembers(projectId: number): ProjectMember[] {
  const rows = getDb()
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      userRole: schema.users.role,
      memberRole: schema.projectMembers.role,
    })
    .from(schema.users)
    .leftJoin(
      schema.projectMembers,
      and(eq(schema.projectMembers.userId, schema.users.id), eq(schema.projectMembers.projectId, projectId)),
    )
    .where(and(eq(schema.users.active, true), sql`(${schema.users.role} = 'admin' or ${schema.projectMembers.userId} is not null)`))
    .orderBy(asc(schema.users.name))
    .all();
  const rank = { workspace: 0, admin: 1, member: 2 } as const;
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      projectRole: r.userRole === "admin" ? ("workspace" as const) : (r.memberRole ?? "member"),
    }))
    .sort((a, b) => rank[a.projectRole] - rank[b.projectRole] || a.name.localeCompare(b.name));
}
