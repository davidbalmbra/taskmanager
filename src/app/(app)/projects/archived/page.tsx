import Link from "next/link";
import { ArrowLeft, Archive } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { listVisibleProjects } from "@/lib/access";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { gradient } from "@/lib/colors";
import { ProjectIcon } from "@/lib/icons";
import { ArchivedList } from "./archived-list";

export const metadata = { title: "Archived projects" };

export default async function ArchivedProjectsPage() {
  const user = await requireAdmin();
  const projects = listVisibleProjects(user)
    .filter((p) => p.archived)
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      taskCount: p.taskCount,
      memberCount: p.memberCount,
      iconNode: (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-on-accent grayscale-[40%]" style={{ background: gradient(p.color) }}>
          <ProjectIcon name={p.icon} size={20} />
        </span>
      ),
    }));

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
        <ArrowLeft size={14} /> Projects
      </Link>
      <PageHeader title="Archived projects" subtitle="Archived projects keep all their history. Restore one to bring it back, or delete it for good." />
      {projects.length === 0 ? (
        <Card className="flex flex-col items-center p-14 text-center">
          <Archive className="mb-3 text-zinc-500" size={28} />
          <p className="font-medium">Nothing archived</p>
          <p className="mt-1 text-sm text-zinc-400">Archive a project from its Edit screen.</p>
        </Card>
      ) : (
        <ArchivedList projects={projects} />
      )}
    </div>
  );
}
