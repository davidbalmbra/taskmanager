import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { listThemes, workspaceTheme } from "@/lib/themes";
import { listStatuses } from "@/lib/tasks";
import { count } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { SettingsView } from "./settings-view";

export const metadata = { title: "Settings" };

export default async function SettingsPage(props: PageProps<"/settings">) {
  const user = await requireUser();
  const { tab } = await props.searchParams;
  const me = getDb()
    .select({ name: schema.users.name, email: schema.users.email, theme: schema.users.theme })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .get()!;
  const isAdmin = user.role === "admin";
  const taskCounts = Object.fromEntries(
    getDb().select({ id: schema.tasks.statusId, n: count() }).from(schema.tasks).groupBy(schema.tasks.statusId).all().map((r) => [r.id ?? 0, r.n]),
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Settings" subtitle={isAdmin ? "Workspace, appearance and your account." : "Appearance and your account."} />
      <SettingsView
        initialTab={typeof tab === "string" ? tab : undefined}
        isAdmin={isAdmin}
        appName={getSetting("app.name")}
        me={me}
        themes={listThemes()}
        defaultThemeId={workspaceTheme().id}
        allowUserThemes={getSetting("appearance.allowUserThemes")}
        statuses={isAdmin ? listStatuses() : []}
        taskCounts={taskCounts}
      />
    </div>
  );
}
