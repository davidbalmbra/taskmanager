"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, ArrowUpRight, CalendarCheck, CheckCircle2, ChevronDown, Clock, Flame, ListTodo, MessageSquare, Minus, Target, Trophy, Zap } from "lucide-react";
import type { TaskLine, UserReport } from "@/lib/user-reports";
import { ACTIONS } from "@/lib/reports-shared";
import { ACTION_COLORS, PREVIOUS, SERIES } from "@/lib/chart-colors";
import { describeDue, PRIORITY_META } from "@/lib/task-meta";
import { color } from "@/lib/colors";
import { Stagger, StaggerItem } from "@/components/motion";
import { BarRow, Donut, Legend, LineChart } from "@/components/charts";
import { Columns, CountUp, hourLabel, PlayInView, PunchCard, Sparkline, SplitBar, StackedColumns, WEEKDAY_NAMES } from "@/components/activity-charts";
import { CompletionHeatmap } from "@/components/heatmap";
import { ActivityFeed } from "@/components/activity-feed";
import { Avatar, Badge, Button, Card, cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { DynamicProjectIcon } from "@/components/dynamic-project-icon";
import { ReportFilters } from "../../report-filters";
import { LastActive } from "../last-active";

const LAYERS = ACTIONS.map((a) => ({ ...a, color: ACTION_COLORS[a.key] }));
const day = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

/** Weekly columns once daily ones would be too thin to read; the newest week is always a full one. */
function toBins(daily: UserReport["daily"]) {
  const step = daily.length > 30 ? 7 : 1;
  const bins: { from: string; to: string; values: Record<string, number> }[] = [];
  for (let end = daily.length; end > 0; end -= step) {
    const part = daily.slice(Math.max(0, end - step), end);
    bins.unshift({
      from: part[0].date,
      to: part[part.length - 1].date,
      values: Object.fromEntries(ACTIONS.map((a) => [a.key, part.reduce((n, d) => n + d.counts[a.key], 0)])),
    });
  }
  return bins;
}

export function UserReportView({ data }: { data: UserReport }) {
  const router = useRouter();
  const { person, kpis: k, previous: prev, days } = data;
  const query = `?days=${days}${data.projectId ? `&project=${data.projectId}` : ""}`;
  const first = person.name.split(" ")[0];
  const bins = toBins(data.daily);
  const before = `the ${days} days before`;
  // A new person or filter replays every entrance; live updates only move what changed.
  const scene = `${person.id}${query}`;

  return (
    <ReportFilters
      path={`/reports/people/${person.id}`}
      days={days}
      projectId={data.projectId}
      projects={data.projects}
      exportHref={`/api/reports/people/${person.id}/export${query}`}
      lead={
        data.others.length > 1 && (
          <div className="w-56">
            <SelectMenu
              label="Person"
              value={person.id}
              onChange={(id) => router.push(`/reports/people/${id}${query}`, { scroll: false })}
              width={240}
              className="py-2"
              options={data.others.map((o) => ({ value: o.id, label: o.active ? o.name : `${o.name} (deactivated)`, icon: <Avatar name={o.name} userId={o.id} size={18} /> }))}
            />
          </div>
        )
      }
    >
      <div key={scene}>
        <Hero data={data} />

        <Stagger className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi label="Tasks completed" value={k.completed} previous={prev.completed} before={before} icon={CheckCircle2} c="emerald" spark={bins.map((_, i) => sumBin(data, bins, i))} />
          <Kpi label="Actions" value={k.actions} previous={prev.actions} before={before} icon={Zap} c="violet" spark={bins.map((b) => ACTIONS.reduce((n, a) => n + b.values[a.key], 0))} />
          <Kpi label="Comments" value={k.comments} previous={prev.comments} before={before} icon={MessageSquare} c="cyan" spark={bins.map((b) => b.values.comments)} />
          <Kpi label="Active days" value={k.activeDays} previous={prev.activeDays} before={before} icon={CalendarCheck} c="amber" spark={bins.map((b) => data.daily.filter((d) => d.date >= b.from && d.date <= b.to && ACTIONS.some((a) => d.counts[a.key])).length)} />
        </Stagger>

        <Panel className="mt-4" title="What they did" note={days > 30 ? "Actions per week" : "Actions per day"} aside={<Legend items={LAYERS} />}>
          {k.actions ? <StackedColumns bins={bins} layers={LAYERS} label={`${person.name}'s actions over the last ${days} days`} /> : <Empty>Nothing in the last {days} days.</Empty>}
        </Panel>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Panel
            className="lg:col-span-2"
            title="Pace"
            note="Tasks completed, adding up through the period"
            aside={<Legend items={[{ label: `Last ${days} days`, color: SERIES.completed }, { label: `The ${days} before`, color: PREVIOUS }]} />}
          >
            <LineChart
              label={`Running total of completed tasks: ${k.completed} in the last ${days} days, ${prev.completed} in ${before}`}
              dates={data.daily.map((d) => d.date)}
              height={200}
              lines={[
                { key: "before", label: `by this point in ${before}`, color: PREVIOUS, values: data.pace.before },
                { key: "now", label: "completed so far", color: SERIES.completed, values: data.pace.now },
              ]}
            />
          </Panel>
          <Panel title="Right now">
            <div className="space-y-5">
              <Figure icon={ListTodo} label="Open tasks" note={k.overdue ? `${k.overdue} overdue` : "none overdue"} bad={k.overdue > 0}><CountUp value={k.open} /></Figure>
              <Figure icon={Clock} label="Typical time to finish" note="median, from added to done">
                {k.cycleDays === null ? "–" : k.cycleDays < 1 ? "Under a day" : <CountUp value={k.cycleDays} decimals={k.cycleDays % 1 ? 1 : 0} suffix={k.cycleDays === 1 ? " day" : " days"} />}
              </Figure>
              <Figure icon={Target} label="Finished on time" note="of completed tasks with a due date">
                {k.onTimeRate === null ? "–" : <CountUp value={Math.round(k.onTimeRate * 100)} suffix="%" />}
              </Figure>
            </div>
          </Panel>
        </div>

        <Panel className="mt-4" title="Last 6 months" note={`${data.heat.total.toLocaleString("en-GB")} ${data.heat.total === 1 ? "action" : "actions"}, one square per day`}>
          <CompletionHeatmap days={data.heat.days} max={data.heat.max} noun={["action", "actions"]} />
        </Panel>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel
            title={`When ${first} is active`}
            note={data.busiest.weekday === null || data.busiest.hour === null ? "By weekday and hour" : `Busiest on ${WEEKDAY_NAMES[data.busiest.weekday]}s, and around ${hourLabel(data.busiest.hour)}`}
          >
            <PunchCard data={data.punch} />
          </Panel>
          <Panel title="Where the work goes" note="Actions per project, with tasks completed">
            {data.byProject.length ? (
              <div className="space-y-4">
                {data.byProject.map((p, i) => (
                  <BarRow
                    key={p.id}
                    icon={<span style={{ color: color(p.color).hex }}><DynamicProjectIcon name={p.icon} size={15} /></span>}
                    label={<Link href={`/projects/${p.id}`} className="hover:text-white hover:underline">{p.name}</Link>}
                    value={p.actions}
                    max={Math.max(...data.byProject.map((x) => x.actions))}
                    color={color(p.color).hex}
                    delay={i * 0.06}
                    suffix={<span className="text-xs tabular-nums text-zinc-500">{p.completed} completed</span>}
                  />
                ))}
              </div>
            ) : (
              <Empty>No project activity in this period.</Empty>
            )}
          </Panel>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Panel title="Time to finish" note="Completed tasks, from added to done">
            {k.completed ? <Columns items={data.finishTimes} color={SERIES.completed} unit={["task", "tasks"]} /> : <Empty>No tasks completed in this period.</Empty>}
          </Panel>
          <Panel title="Against the due date" note="Completed tasks">
            {k.completed ? (
              <SplitBar
                label="Completed tasks against their due date"
                parts={[
                  { key: "early", label: "Early", color: "light-dark(#008a17, #0aac23)", value: data.punctuality.early },
                  { key: "onDay", label: "On the day", color: ACTION_COLORS.added, value: data.punctuality.onDay },
                  { key: "late", label: "Late", color: "#dc3c3d", value: data.punctuality.late },
                  { key: "noDate", label: "No due date", color: "var(--color-zinc-500)", value: data.punctuality.noDate },
                ]}
              />
            ) : (
              <Empty>No tasks completed in this period.</Empty>
            )}
          </Panel>
          <Panel title="Completed by priority">
            <div className="space-y-4">
              {data.completedByPriority.map((p, i) => (
                <BarRow key={p.priority} label={PRIORITY_META[p.priority].label} value={p.count} max={Math.max(1, ...data.completedByPriority.map((x) => x.count))} color={PRIORITY_META[p.priority].color} delay={i * 0.06} />
              ))}
            </div>
          </Panel>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Open tasks by status">
            <Donut centerLabel="open" items={data.openByStatus.map((s) => ({ key: s.id, label: s.name, color: color(s.color).hex, value: s.count }))} />
          </Panel>
          <Panel title="Works with" note="People on the same tasks, open now or completed in this period">
            {data.teammates.length ? (
              <div className="space-y-4">
                {data.teammates.slice(0, 6).map((t, i) => (
                  <BarRow key={t.id} icon={<Avatar name={t.name} userId={t.id} size={20} />} label={t.name} value={t.shared} max={data.teammates[0].shared} color={SERIES.created} delay={i * 0.06} />
                ))}
              </div>
            ) : (
              <Empty>No shared tasks.</Empty>
            )}
          </Panel>
        </div>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <Panel title={`On ${first}'s list`} note={`${k.open} open ${k.open === 1 ? "task" : "tasks"}, soonest due first`}>
            <TaskList items={data.openTasks} empty="Nothing open right now." />
          </Panel>
          <Panel title="Completed" note={`${k.completed} in the last ${days} days`}>
            <TaskList items={data.completedTasks} empty="No tasks completed in this period." />
          </Panel>
        </div>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Everything, newest first" note={data.feedTotal > data.feed.length ? `The latest ${data.feed.length} of ${data.feedTotal} actions` : undefined}>
            <More items={data.feed} step={12}>{(items) => <ActivityFeed items={items} />}</More>
          </Panel>
          <Panel title="The numbers, day by day" note="Days with any activity">
            <DayTable daily={data.daily} />
          </Panel>
        </div>
      </div>
    </ReportFilters>
  );
}

const sumBin = (data: UserReport, bins: { from: string; to: string }[], i: number) =>
  data.daily.reduce((n, d) => (d.date >= bins[i].from && d.date <= bins[i].to ? n + d.completed : n), 0);

function Hero({ data }: { data: UserReport }) {
  const { person, streak } = data;
  return (
    <Card className="relative overflow-hidden p-6">
      <motion.div
        aria-hidden
        className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl"
        animate={{ x: [0, -50, 0], y: [0, 24, 0], scale: [1, 1.2, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="absolute -bottom-32 left-1/4 h-64 w-64 rounded-full bg-fuchsia-500/15 blur-3xl"
        animate={{ x: [0, 60, 0], scale: [1.1, 1, 1.1] }}
        transition={{ duration: 17, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-5">
        <motion.div className="relative h-[88px] w-[88px] shrink-0" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 15 }}>
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full bg-[conic-gradient(var(--color-violet-500),var(--color-fuchsia-500),transparent_70%,var(--color-violet-500))]"
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
          />
          <span className="absolute inset-1 flex items-center justify-center rounded-full bg-zinc-950"><Avatar name={person.name} userId={person.id} size={72} /></span>
        </motion.div>
        <motion.div className="min-w-0 flex-1 basis-52" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12, type: "spring", stiffness: 220, damping: 24 }}>
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {person.name}
            {person.admin && <Badge className="bg-violet-500/15 text-violet-300">Admin</Badge>}
            {!person.active && <Badge className="bg-white/[0.06] text-zinc-400">Deactivated</Badge>}
          </h2>
          <p className="mt-0.5 truncate text-sm text-zinc-400">{person.email}</p>
          <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-zinc-500">
            <LastActive at={person.lastActive} />
            <span>· Joined {day(person.joined, { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
        </motion.div>
        <div className="flex gap-3">
          <Streak icon={Flame} value={streak.current} label="day streak" lit={streak.current > 0} delay={0.2} />
          <Streak icon={Trophy} value={streak.best} label="best in 6 months" delay={0.3} />
        </div>
      </div>
    </Card>
  );
}

function Streak({ icon: Icon, value, label, lit, delay }: { icon: typeof Flame; value: number; label: string; lit?: boolean; delay: number }) {
  return (
    <motion.div
      className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3"
      title="Days in a row with any activity. Quiet weekends don't break it."
      initial={{ opacity: 0, y: 16, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay }}
    >
      <motion.span
        className={cn("origin-bottom", lit ? "text-orange-400" : "text-zinc-400")}
        animate={lit ? { scale: [1, 1.15, 0.97, 1.1, 1], rotate: [0, -4, 3, -2, 0] } : undefined}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      >
        <Icon size={22} />
      </motion.span>
      <span>
        <CountUp value={value} className="block text-xl font-semibold leading-tight" />
        <span className="block whitespace-nowrap text-xs text-zinc-500">{label}</span>
      </span>
    </motion.div>
  );
}

function Kpi({ label, value, previous, before, icon: Icon, c, spark }: { label: string; value: number; previous: number; before: string; icon: typeof Clock; c: string; spark: number[] }) {
  const diff = value - previous;
  const Arrow = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
  return (
    <StaggerItem>
      <Card className="relative h-full overflow-hidden p-5">
        <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl" style={{ background: color(c).hex }} />
        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${color(c).hex}22`, color: color(c).hex }}><Icon size={18} /></div>
        <CountUp value={value} className="text-3xl font-semibold" />
        <p className="mt-1 text-sm text-zinc-300">{label}</p>
        <p className="mt-0.5 flex items-start gap-1 text-xs text-zinc-500">
          <Arrow size={13} className="mt-px shrink-0" />
          {diff === 0 ? `same as ${before}` : `${Math.abs(diff)} ${diff > 0 ? "more" : "fewer"} than ${before}`}
        </p>
        <div className="mt-3"><Sparkline values={spark} color={color(c).hex} delay={0.3} /></div>
      </Card>
    </StaggerItem>
  );
}

/** A card that rises in, then plays its chart, when it's scrolled to. */
function Panel({ title, note, aside, className, children }: { title: string; note?: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <motion.div
      className={cn("min-w-0", className)}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ type: "spring", stiffness: 200, damping: 24 }}
    >
      <Card className="h-full p-5">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div>
            <h2 className="font-semibold">{title}</h2>
            {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
          </div>
          {aside}
        </div>
        <PlayInView>{children}</PlayInView>
      </Card>
    </motion.div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-zinc-500">{children}</p>;

function Figure({ icon: Icon, label, note, bad, children }: { icon: typeof Clock; label: string; note: string; bad?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-300"><Icon size={16} /></span>
      <div>
        <p className="text-xl font-semibold">{children}</p>
        <p className="text-sm text-zinc-300">{label}</p>
        <p className={cn("text-xs", bad ? "text-red-300" : "text-zinc-500")}>{note}</p>
      </div>
    </div>
  );
}

/** Shows a list a stretch at a time. */
function More<T>({ items, step, children }: { items: T[]; step: number; children: (shown: T[]) => ReactNode }) {
  const [n, setN] = useState(step);
  return (
    <>
      {children(items.slice(0, n))}
      {items.length > n && (
        <Button variant="ghost" className="mt-2 w-full py-2" onClick={() => setN(n + step)}>
          <ChevronDown size={15} /> Show {Math.min(step, items.length - n)} more
        </Button>
      )}
    </>
  );
}

function TaskList({ items, empty }: { items: TaskLine[]; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <More items={items} step={8}>
      {(shown) => (
        <ul className="-mx-2 space-y-0.5">
          <AnimatePresence initial>
            {shown.map((t, i) => {
              const due = t.completedDay ? null : describeDue(t.dueDate, false);
              return (
                <motion.li key={t.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 300, damping: 28, delay: (i % 8) * 0.04 }}>
                  <Link href={`/projects/${t.projectId}/${t.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.04]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRIORITY_META[t.priority].color }} title={`${PRIORITY_META[t.priority].label} priority`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-zinc-100">{t.title}</span>
                      {t.status && (
                        <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: color(t.status.color).hex }} /> {t.status.name}
                        </span>
                      )}
                    </span>
                    {t.completedDay ? (
                      <span className="shrink-0 text-right text-xs text-zinc-400">
                        {day(t.completedDay)}
                        <span className="block text-[11px] text-zinc-500">{t.days! < 1 ? "under a day" : `took ${Math.round(t.days!)} ${Math.round(t.days!) === 1 ? "day" : "days"}`}</span>
                      </span>
                    ) : (
                      due && <span suppressHydrationWarning className={cn("shrink-0 text-xs", due.tone === "overdue" ? "text-red-300" : due.tone === "soon" ? "text-amber-300" : "text-zinc-400")}>{due.text}</span>
                    )}
                  </Link>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </More>
  );
}

function DayTable({ daily }: { daily: UserReport["daily"] }) {
  const rows = daily.map((d) => ({ ...d, total: ACTIONS.reduce((n, a) => n + d.counts[a.key], 0) })).filter((d) => d.total).reverse();
  const max = Math.max(1, ...rows.map((r) => r.total));
  if (!rows.length) return <Empty>No activity in this period.</Empty>;
  const head = ["Added", "Marked done", "Comments", "Status", "Edits"];
  return (
    <More items={rows} step={14}>
      {(shown) => (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-right text-xs tabular-nums">
            <thead className="text-zinc-500">
              <tr className="border-b border-white/[0.08]">
                <th className="py-2 pr-2 text-left font-normal">Day</th>
                {head.map((h, i) => <th key={h} className="px-1.5 py-2 font-normal" title={ACTIONS[i].label}>{h}</th>)}
                <th className="py-2 pl-3 text-left font-normal">All</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <motion.tr key={r.date} className="border-b border-white/[0.04] hover:bg-white/[0.03]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: (i % 14) * 0.03 }}>
                  <th scope="row" className="whitespace-nowrap py-2 pr-2 text-left font-normal text-zinc-300">{day(r.date, { weekday: "short", day: "numeric", month: "short" })}</th>
                  {ACTIONS.map((a) => <td key={a.key} className={cn("px-1.5", r.counts[a.key] ? "text-zinc-200" : "text-zinc-600")}>{r.counts[a.key]}</td>)}
                  <td className="w-24 pl-3">
                    <span className="flex items-center gap-2">
                      <span className="w-5 text-left font-medium text-zinc-100">{r.total}</span>
                      <motion.span className="h-1.5 rounded-full bg-violet-500" initial={{ width: 0 }} animate={{ width: `${(r.total / max) * 60}%` }} transition={{ type: "spring", stiffness: 120, damping: 18, delay: 0.1 + (i % 14) * 0.03 }} />
                    </span>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </More>
  );
}
