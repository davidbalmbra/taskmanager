import { asc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { UsersTable } from "./users-table";
import { emailReady } from "@/lib/email/send";
import { getSetting } from "@/lib/settings";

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

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Users" subtitle="Add people, set roles and control who can sign in." />
      <UsersTable users={rows} meId={me.id} canWelcome={emailReady() && getSetting("email.events").welcome} />
    </div>
  );
}
