import Link from "next/link";
import { and, count, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { AlertTriangle, CheckCircle2, FolderKanban, ListTodo, Sparkles, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { listVisibleProjects } from "@/lib/access";
import { AnimatedNumber, FadeIn, Stagger, StaggerItem, TiltCard } from "@/components/motion";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { gradient, color } from "@/lib/colors";
import { ProjectIcon } from "@/lib/icons";
import { listMyTasks, listStatuses } from "@/lib/tasks";
import { MyTasks } from "@/components/tasks/my-tasks";
import { buildReport, completionHeatmap, recentActivity } from "@/lib/reports";
import { CompletionHeatmap } from "@/components/heatmap";
import { LineChart, Legend, Ring } from "@/components/charts";
import { SERIES } from "@/lib/chart-colors";
import { ActivityFeed } from "@/components/activity-feed";

export const metadata = { title: "Dashboard" };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { welcome } = await props.searchParams;
  const db = getDb();
  const projects = listVisibleProjects(user).filter((p) => !p.archived);
  const ids = projects.map((p) => p.id);

  const doneIds = db.select({ id: schema.statuses.id }).from(schema.statuses).where(eq(schema.statuses.isDone, true)).all().map((s) => s.id);
  const notDone = doneIds.length ? sql`(${schema.tasks.statusId} is null or ${schema.tasks.statusId} not in (${sql.join(doneIds, sql`, `)}))` : sql`1=1`;
  const today = new Date().toISOString().slice(0, 10);

  const stat = (where: ReturnType<typeof and>) =>
    ids.length === 0 ? 0 : db.select({ n: count() }).from(schema.tasks).where(and(inArray(schema.tasks.projectId, ids), where)).get()!.n;

  const open = stat(notDone);
  const overdue = stat(and(notDone, isNotNull(schema.tasks.dueDate), lt(schema.tasks.dueDate, today)));
  const done = stat(doneIds.length ? inArray(schema.tasks.statusId, doneIds) : sql`0`);

  const myTasks = listMyTasks(user);
  const trend = buildReport(user, 14, null);
  const doneById = Object.fromEntries(trend.projectStats.map((p) => [p.id, p]));
  const activity = recentActivity(user, 20);
  const heat = completionHeatmap(user, 26);
  const projectIcons: Record<string, React.ReactNode> = Object.fromEntries(projects.map((p) => [p.id, <ProjectIcon key={p.id} name={p.icon} size={10} />]));
  for (const t of myTasks) if (t.personal) projectIcons[t.projectId] = <UserRound size={10} />;

  const cards = [
    { label: "Projects", value: projects.length, icon: FolderKanban, c: "violet" },
    { label: "Open tasks", value: open, icon: ListTodo, c: "blue" },
    { label: "Overdue", value: overdue, icon: AlertTriangle, c: "red" },
    { label: "Completed", value: done, icon: CheckCircle2, c: "emerald" },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={
          <>
            {greeting()}, <span className="text-shimmer">{user.name.split(" ")[0]}</span>
          </>
        }
        subtitle={welcome ? (user.role === "admin" && projects.length === 0 ? "Your workspace is ready. Start by creating a project and inviting your team." : "Welcome aboard! Here's what's on your plate.") : "Here's what's happening across your projects."}
      />

      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <StaggerItem key={c.label}>
            <TiltCard>
              <Card className="relative overflow-hidden p-5">
                <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl" style={{ background: gradient(c.c) }} />
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${color(c.c).hex}22`, color: color(c.c).hex }}>
                  <c.icon size={20} />
                </div>
                <AnimatedNumber value={c.value} className="text-3xl font-semibold tabular-nums" />
                <p className="mt-1 text-sm text-zinc-400">{c.label}</p>
              </Card>
            </TiltCard>
          </StaggerItem>
        ))}
      </Stagger>

      <FadeIn delay={0.15} className="mt-10">
        <div className="mb-4 flex items-baseline gap-2">
          <h2 className="text-lg font-semibold">My tasks</h2>
          {myTasks.length > 0 && <span className="text-sm text-zinc-500">{myTasks.length} open · by due date, then priority</span>}
        </div>
        <MyTasks tasks={myTasks} statuses={listStatuses()} projectIcons={projectIcons} />
      </FadeIn>

      <FadeIn delay={0.25} className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Your projects</h2>
        {projects.length === 0 ? (
          <Card className="flex flex-col items-center p-12 text-center">
            <Sparkles className="mb-3 text-violet-300" />
            <p className="font-medium">No projects yet</p>
            <p className="mt-1 text-sm text-zinc-400">
              {user.role === "admin" ? (
                <>
                  <Link href="/projects" className="text-violet-300 hover:underline">Create your first project</Link> to get going.
                </>
              ) : (
                "An admin needs to add you to a project."
              )}
            </p>
          </Card>
        ) : (
          <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" gap={0.05}>
            {projects.slice(0, 6).map((p) => {
              return (
                <StaggerItem key={p.id}>
                  <Link href={`/projects/${p.id}`}>
                    <TiltCard>
                      <Card className="group p-5 transition-colors hover:border-white/20">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-on-accent shadow-lg transition-transform group-hover:rotate-6" style={{ background: gradient(p.color) }}>
                            <ProjectIcon name={p.icon} size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{p.name}</p>
                            <p className="text-xs text-zinc-500">{doneById[p.id]?.open ?? 0} open · {p.memberCount} members</p>
                          </div>
                          <Ring value={p.taskCount ? (doneById[p.id]?.done ?? 0) / p.taskCount : 0} color={color(p.color).hex} size={40} />
                        </div>
                      </Card>
                    </TiltCard>
                  </Link>
                </StaggerItem>
              );
            })}
          </Stagger>
        )}
      </FadeIn>

      <FadeIn delay={0.35} className="mt-10">
        <div className="mb-4 flex items-baseline gap-2">
          <h2 className="text-lg font-semibold">Activity</h2>
          <span className="text-sm text-zinc-500">across your team projects</span>
        </div>
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">Last 14 days</h3>
                  <p className="text-xs text-zinc-500">
                    {trend.kpis.completed} completed · {trend.kpis.created} created ·{" "}
                    <Link href="/reports" className="text-violet-300 hover:underline">See reports</Link>
                  </p>
                </div>
                <Legend items={[{ label: "Created", color: SERIES.created }, { label: "Completed", color: SERIES.completed }]} />
              </div>
              <LineChart
                label="Tasks created and completed per day over the last 14 days"
                height={180}
                dates={trend.series.map((p) => p.date)}
                lines={[
                  { key: "created", label: "created", color: SERIES.created, values: trend.series.map((p) => p.created) },
                  { key: "completed", label: "completed", color: SERIES.completed, values: trend.series.map((p) => p.completed) },
                ]}
              />
            </Card>
            <Card className="p-5">
              <div className="mb-4">
                <h3 className="font-semibold">Completed tasks</h3>
                <p className="text-xs text-zinc-500">{heat.total} in the last 6 months · brighter means more done that day</p>
              </div>
              <CompletionHeatmap days={heat.days} max={heat.max} />
            </Card>
          </div>
          <Card className="flex flex-col p-5 lg:col-span-2">
            <h3 className="mb-2 font-semibold">Recent activity</h3>
            {/* On wide screens the list fills the height of the two charts beside it and scrolls inside. */}
            <div className="lg:relative lg:min-h-0 lg:flex-1">
              <div className="lg:absolute lg:inset-0 lg:-mr-2 lg:overflow-y-auto lg:pr-2">
                <ActivityFeed items={activity} />
              </div>
            </div>
          </Card>
        </div>
      </FadeIn>
    </div>
  );
}
