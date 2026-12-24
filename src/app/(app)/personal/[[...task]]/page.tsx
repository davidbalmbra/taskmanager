import { notFound } from "next/navigation";
import { Lock, UserRound } from "lucide-react";
import { getCurrentUser, requireUser } from "@/lib/auth";
import type { Metadata } from "next";
import { listProjectMembers } from "@/lib/access";
import { getPersonalProjectId } from "@/lib/personal";
import { getTaskDetail, getTaskForUser, listProjectTasks, listStatuses } from "@/lib/tasks";
import { isUuid } from "@/lib/ids";
import { FadeIn } from "@/components/motion";
import { TaskBoard } from "@/components/tasks/task-board";
import { boardFilters, savedTaskView } from "@/lib/prefs";
import { TaskDrawer } from "@/components/tasks/task-drawer";

export async function generateMetadata(props: PageProps<"/personal/[[...task]]">): Promise<Metadata> {
  const user = await getCurrentUser();
  const { task } = await props.params;
  const t = user && task?.length === 1 && isUuid(task[0]) ? getTaskForUser(user, task[0]) : null;
  return { title: t && user && t.projectId === getPersonalProjectId(user.id) ? `Personal tasks · ${t.title}` : "Personal tasks" };
}

export default async function PersonalPage(props: PageProps<"/personal/[[...task]]">) {
  const user = await requireUser();
  const { task } = await props.params;
  if (task && (task.length > 1 || !isUuid(task[0]))) notFound();
  const projectId = getPersonalProjectId(user.id);
  const detail = task ? getTaskDetail(user, task[0]) : null;
  const statuses = listStatuses();
  const tasks = listProjectTasks(projectId);
  const members = listProjectMembers(projectId);
  const open = tasks.filter((t) => !statuses.find((s) => s.id === t.statusId)?.isDone).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-white/[0.08] p-8">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-500/25 via-fuchsia-500/10 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-5">
          <FadeIn y={0} className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent shadow-2xl shadow-violet-500/30">
            <UserRound size={30} />
          </FadeIn>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">Personal tasks</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-400">
              <Lock size={13} /> Only you can see this list{open > 0 && <> · {open} open</>}
            </p>
          </div>
        </div>
      </div>
      <FadeIn delay={0.1}>
        <TaskBoard initialFilters={boardFilters(user.id, "personal")} initialView={savedTaskView(user.id, "personal")} projectId={projectId} tasks={tasks} statuses={statuses} members={members} meId={user.id} basePath="/personal" personal />
      </FadeIn>
      <TaskDrawer detail={detail && detail.projectId === projectId ? detail : null} statuses={statuses} members={members} meId={user.id} basePath="/personal" personal />
    </div>
  );
}
