import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { listVisibleProjects } from "@/lib/access";
import { Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  if (!isSetupComplete()) redirect("/setup");
  const user = await requireUser();
  const projects = listVisibleProjects(user)
    .filter((p) => !p.archived)
    .map(({ id, name, color, icon }) => ({ id, name, color, icon }));

  return (
    <div className="flex min-h-screen bg-zinc-950">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(139,92,246,0.15),transparent)]" />
      <Sidebar user={user} appName={getSetting("app.name")} projects={projects} />
      <main className="relative flex-1 overflow-x-hidden px-6 py-8 lg:px-10">{children}</main>
    </div>
  );
}
