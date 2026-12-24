import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { count, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { listVisibleProjects, personalProjectId } from "@/lib/access";
import { Sidebar } from "@/components/sidebar";
import { ProjectIcon } from "@/lib/icons";
import { LiveUpdates } from "@/components/live-updates";
import { openTaskCounts } from "@/lib/tasks";
import { avatarMap } from "@/lib/avatars";
import { AvatarProvider } from "@/components/avatar";
import { NotificationProvider } from "@/components/notifications/provider";
import { unreadCount } from "@/lib/notifications";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  if (!isSetupComplete()) redirect("/setup");
  const user = await requireUser();
  const visible = listVisibleProjects(user).filter((p) => !p.archived);
  const counts = openTaskCounts(visible.map((p) => p.id));
  const own = personalProjectId(user.id);
  const navCounts = {
    personal: own ? (openTaskCounts([own])[own] ?? 0) : 0,
    projects: visible.length,
    users: user.role === "admin" ? (getDb().select({ n: count() }).from(schema.users).where(eq(schema.users.active, true)).get()?.n ?? 0) : 0,
  };
  const projects = visible.map(({ id, name, color, icon }) => ({ id, name, color, open: counts[id] ?? 0, icon: <ProjectIcon name={icon} size={15} /> }));

  return (
    <AvatarProvider photos={avatarMap()}>
    <NotificationProvider initialUnread={unreadCount(user)}>
    <div className="flex min-h-screen flex-col bg-zinc-950 md:flex-row">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,color-mix(in_oklab,var(--color-violet-500)_15%,transparent),transparent)]" />
      <Sidebar user={user} appName={getSetting("app.name")} projects={projects} counts={navCounts} />
      <main className="relative min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 md:py-8 lg:px-10">{children}</main>
      <LiveUpdates meId={user.id} />
    </div>
    </NotificationProvider>
    </AvatarProvider>
  );
}
