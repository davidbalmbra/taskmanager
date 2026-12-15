import { and, asc, eq, isNull } from "drizzle-orm";
import { listPendingInvites } from "@/lib/invites";
import { requireAdmin } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { UsersTable } from "./users-table";
import { emailReady } from "@/lib/email/send";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const rows = getDb()
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      active: schema.users.active,
      lastLoginAt: schema.users.lastLoginAt,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .orderBy(asc(schema.users.name))
    .all()
    .map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString() }));

  const db = getDb();
  const projects = db
    .select({ id: schema.projects.id, name: schema.projects.name, color: schema.projects.color })
    .from(schema.projects)
    .where(and(isNull(schema.projects.personalOwnerId), eq(schema.projects.archived, false)))
    .orderBy(asc(schema.projects.name))
    .all();
  const invites = listPendingInvites(new Map(projects.map((p) => [p.id, p.name])));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Users" subtitle="Invite people, set roles and control who can sign in." />
      <UsersTable users={rows} meId={me.id} emailOn={emailReady()} projects={projects} invites={invites} />
    </div>
  );
}
