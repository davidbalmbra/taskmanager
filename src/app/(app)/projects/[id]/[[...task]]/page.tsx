import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { Archive } from "lucide-react";
import { canManageProject, canSeeProject, listProjectMembers } from "@/lib/access";
import { getDb, schema } from "@/lib/db";
import { FadeIn } from "@/components/motion";
import { gradient } from "@/lib/colors";
import { ProjectIcon } from "@/lib/icons";
import { ProjectAdminBar } from "../project-admin-bar";
import { MembersButton } from "../members-modal";
import { getTaskDetail, getTaskForUser, listProjectTasks, listStatuses } from "@/lib/tasks";
import { getCurrentUser, requireUser } from "@/lib/auth";
import type { Metadata } from "next";
import { TaskBoard } from "@/components/tasks/task-board";
import { boardFilters, savedTaskView } from "@/lib/prefs";
import { TaskDrawer } from "@/components/tasks/task-drawer";

/** Tab title: app name (from the layout), then the project, then the open task. */
export async function generateMetadata(props: PageProps<"/projects/[id]/[[...task]]">): Promise<Metadata> {
  const user = await getCurrentUser();
  const { id, task } = await props.params;
  if (!user || !isUuid(id) || !canSeeProject(user, id)) return {};
  const project = getDb().select({ name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, id)).get();
  if (!project) return {};
  const t = task?.length === 1 && isUuid(task[0]) ? getTaskForUser(user, task[0]) : null;
  return { title: t && t.projectId === id ? `${project.name} · ${t.title}` : project.name };
}

export default async function ProjectPage(props: PageProps<"/projects/[id]/[[...task]]">) {
  const user = await requireUser();
  const { id, task: taskPath } = await props.params;
  if (!isUuid(id) || !canSeeProject(user, id)) notFound();
  // /projects/{project}/{task} opens the task drawer; anything deeper is a 404.
  if (taskPath && (taskPath.length > 1 || !isUuid(taskPath[0]))) notFound();
  const taskParam = taskPath?.[0];
  const db = getDb();
  const project = db.select().from(schema.projects).where(eq(schema.projects.id, id)).get();
  if (!project) notFound();
  // Personal lists live at /personal, never under /projects.
  if (project.personalOwnerId) redirect(taskParam ? `/personal/${taskParam}` : "/personal");

  const members = listProjectMembers(id);

  const canManage = canManageProject(user, id);
  const detail = isUuid(taskParam) ? getTaskDetail(user, taskParam) : null;
  const statuses = listStatuses();
  const tasks = listProjectTasks(id);
  const candidates = canManage
    ? db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
        .from(schema.users).where(and(eq(schema.users.active, true), eq(schema.users.role, "user"))).orderBy(asc(schema.users.name)).all()
    : [];

  return (
    <div className="mx-auto max-w-6xl">
      {project.archived && (
        <FadeIn className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-200">
          <Archive size={16} />
          <span className="flex-1">This project is archived. All of its history is kept.</span>
          {user.role === "admin" && <Link href="/projects/archived" className="font-medium text-amber-300 hover:underline">Manage archived projects</Link>}
        </FadeIn>
      )}
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-white/[0.08] p-8">
        <div className="absolute inset-0 opacity-25" style={{ background: gradient(project.color) }} />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/70 to-transparent" />
        <div className="relative flex flex-wrap items-start gap-5">
          <FadeIn y={0} className="flex h-16 w-16 items-center justify-center rounded-2xl text-on-accent shadow-2xl" style={{ background: gradient(project.color) }}>
            <ProjectIcon name={project.icon} size={30} />
          </FadeIn>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
            {project.description && <p className="mt-1 max-w-2xl text-zinc-300">{project.description}</p>}
            <MembersButton projectId={id} members={members} candidates={candidates} canManage={canManage} meId={user.id} />
          </div>
          {canManage && <ProjectAdminBar project={project} isWorkspaceAdmin={user.role === "admin"} />}
        </div>
      </div>

      <FadeIn delay={0.1}>
        <TaskBoard key={id} initialFilters={boardFilters(user.id, id)} initialView={savedTaskView(user.id, id)} projectId={id} tasks={tasks} statuses={statuses} members={members} meId={user.id} />
      </FadeIn>
      <TaskDrawer detail={detail && detail.projectId === id ? detail : null} statuses={statuses} members={members} meId={user.id} />
    </div>
  );
}
