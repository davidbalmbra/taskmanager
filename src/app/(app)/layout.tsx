import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { listVisibleProjects } from "@/lib/access";
import { Sidebar } from "@/components/sidebar";
import { ProjectIcon } from "@/lib/icons";
import { LiveUpdates } from "@/components/live-updates";
import { openTaskCounts } from "@/lib/tasks";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  if (!isSetupComplete()) redirect("/setup");
  const user = await requireUser();
  const visible = listVisibleProjects(user).filter((p) => !p.archived);
  const counts = openTaskCounts(visible.map((p) => p.id));
  const projects = visible.map(({ id, name, color, icon }) => ({ id, name, color, open: counts[id] ?? 0, icon: <ProjectIcon name={icon} size={15} /> }));

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 md:flex-row">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,color-mix(in_oklab,var(--color-violet-500)_15%,transparent),transparent)]" />
      <Sidebar user={user} appName={getSetting("app.name")} projects={projects} />
      <main className="relative min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 md:py-8 lg:px-10">{children}</main>
      <LiveUpdates meId={user.id} />
    </div>
  );
}
