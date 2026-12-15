import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { findLink } from "@/lib/invites";
import { Aurora } from "@/components/motion";
import { LinkProblem } from "@/components/link-problem";
import { SetPasswordForm } from "@/components/set-password-form";

export const metadata = { title: "Accept invitation" };

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;
  const found = findLink(token, "invite");
  let content;
  if (!found.row) {
    content = <LinkProblem message={found.error} />;
  } else {
    const inv = found.row;
    const db = getDb();
    const inviter = inv.invitedById ? db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, inv.invitedById)).get() : null;
    let ids: string[] = [];
    try {
      ids = JSON.parse(inv.projectIds);
    } catch {}
    const projects = ids.length
      ? db.select({ name: schema.projects.name }).from(schema.projects).where(and(inArray(schema.projects.id, ids), isNull(schema.projects.personalOwnerId))).all().map((p) => p.name)
      : [];
    content = <SetPasswordForm mode="invite" token={token} appName={getSetting("app.name")} email={inv.email} inviterName={inviter?.name} projects={projects} />;
  }
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      {content}
    </main>
  );
}
