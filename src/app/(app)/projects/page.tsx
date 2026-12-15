import Link from "next/link";
import { Archive, FolderPlus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listVisibleProjects } from "@/lib/access";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { Stagger, StaggerItem, TiltCard } from "@/components/motion";
import { gradient } from "@/lib/colors";
import { ProjectIcon } from "@/lib/icons";
import { NewProjectButton } from "./new-project-button";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const all = listVisibleProjects(user);
  const projects = all.filter((p) => !p.archived);
  const archivedCount = all.length - projects.length;
  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Projects"
        subtitle={isAdmin ? "Every project in the workspace." : "Projects you've been added to."}
        actions={
          isAdmin && (
            <>
              {archivedCount > 0 && (
                <Link href="/projects/archived" className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-zinc-300 transition-colors hover:bg-white/5 hover:text-white">
                  <Archive size={15} /> Archived ({archivedCount})
                </Link>
              )}
              <NewProjectButton />
            </>
          )
        }
      />
      {projects.length === 0 ? (
        <Card className="flex flex-col items-center p-14 text-center">
          <FolderPlus className="mb-3 text-violet-300" size={28} />
          <p className="font-medium">No projects yet</p>
          <p className="mt-1 text-sm text-zinc-400">{isAdmin ? "Create one to start adding tasks." : "Ask an admin to add you to a project."}</p>
        </Card>
      ) : (
        <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
                        return (
              <StaggerItem key={p.id}>
                <Link href={`/projects/${p.id}`}>
                  <TiltCard>
                    <Card className="group relative overflow-hidden p-6 transition-colors hover:border-white/20">
                      <div className="absolute inset-x-0 top-0 h-1 origin-left scale-x-50 transition-transform duration-500 group-hover:scale-x-100" style={{ background: gradient(p.color) }} />
                      <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-10 blur-2xl transition-opacity group-hover:opacity-30" style={{ background: gradient(p.color) }} />
                      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-on-accent shadow-lg transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" style={{ background: gradient(p.color) }}>
                        <ProjectIcon name={p.icon} size={22} />
                      </span>
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-lg font-semibold">{p.name}</h3>
                      </div>
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm text-zinc-400">{p.description || "No description"}</p>
                      <div className="mt-4 flex gap-4 text-xs text-zinc-500">
                        <span>{p.taskCount} tasks</span>
                        <span>{p.memberCount} members</span>
                      </div>
                    </Card>
                  </TiltCard>
                </Link>
              </StaggerItem>
            );
          })}
        </Stagger>
      )}
    </div>
  );
}
