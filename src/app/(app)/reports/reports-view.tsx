"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Clock, ListTodo, PlusCircle, Target, UserRound } from "lucide-react";
import type { ReportData } from "@/lib/reports";
import type { SessionUser } from "@/lib/auth";
import { PRIORITY_META } from "@/lib/task-meta";
import { color } from "@/lib/colors";
import { AnimatedNumber, Stagger, StaggerItem } from "@/components/motion";
import { BarRow, Donut, Legend, LineChart, Ring, SERIES } from "@/components/charts";
import { Avatar, Card, cn } from "@/components/ui";
import { DynamicProjectIcon } from "@/components/dynamic-project-icon";
import { ReportFilters } from "./report-filters";

export function ReportsView({ data, me }: { data: ReportData; me: SessionUser }) {
  const k = data.kpis;
  const dates = data.series.map((p) => p.date);
  const kpis = [
    { label: "Completed", value: k.completed, icon: CheckCircle2, c: "emerald", note: `in the last ${data.days} days` },
    { label: "Created", value: k.created, icon: PlusCircle, c: "blue", note: `in the last ${data.days} days` },
    { label: "Open now", value: k.open, icon: ListTodo, c: "violet", note: "not done yet" },
    { label: "Overdue", value: k.overdue, icon: AlertTriangle, c: "red", note: "past their due date" },
  ];
  const maxLoad = Math.max(1, ...data.workload.map((w) => w.open));
  const maxPrio = Math.max(1, ...data.byPriority.map((p) => p.count));
  const exportHref = `/api/reports/export${data.projectId ? `?project=${data.projectId}` : ""}`;

  return (
    <ReportFilters path="/reports" days={data.days} projectId={data.projectId} projects={data.projects} exportHref={exportHref}>
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((c) => (
          <StaggerItem key={c.label}>
            <Card className="relative overflow-hidden p-5">
              <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl" style={{ background: color(c.c).hex }} />
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${color(c.c).hex}22`, color: color(c.c).hex }}>
                <c.icon size={18} />
              </div>
              <AnimatedNumber value={c.value} className="text-3xl font-semibold tabular-nums" />
              <p className="mt-1 text-sm text-zinc-300">{c.label}</p>
              <p className="text-xs text-zinc-500">{c.note}</p>
            </Card>
          </StaggerItem>
        ))}
      </Stagger>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Created vs completed</h2>
            <Legend items={[{ label: "Created", color: SERIES.created }, { label: "Completed", color: SERIES.completed }]} />
          </div>
          <LineChart
            key={`${data.days}-${data.projectId}`}
            label={`Tasks created and completed per day over the last ${data.days} days`}
            dates={dates}
            lines={[
              { key: "created", label: "created", color: SERIES.created, values: data.series.map((p) => p.created) },
              { key: "completed", label: "completed", color: SERIES.completed, values: data.series.map((p) => p.completed) },
            ]}
          />
        </Card>
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="font-semibold">Flow</h2>
          <Stat icon={Clock} label="Typical time to finish" value={k.cycleDays === null ? "–" : k.cycleDays < 1 ? "Under a day" : `${k.cycleDays} days`} note="median, tasks completed in range" />
          <Stat icon={Target} label="Finished on time" value={k.onTimeRate === null ? "–" : `${Math.round(k.onTimeRate * 100)}%`} note="of completed tasks that had a due date" />
          <div className="mt-auto">
            <p className="mb-2 text-xs text-zinc-500">Open tasks over time</p>
            <LineChart
              key={`open-${data.days}-${data.projectId}`}
              compact
              area
              height={70}
              label={`Open tasks at the end of each day over the last ${data.days} days`}
              dates={dates}
              lines={[{ key: "open", label: "open", color: SERIES.open, values: data.series.map((p) => p.open) }]}
            />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">By status</h2>
          <Donut centerLabel="tasks" items={data.byStatus.map((s) => ({ key: s.id, label: s.name, color: color(s.color).hex, value: s.count }))} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Open by priority</h2>
          <div className="space-y-4">
            {data.byPriority.map((p, i) => (
              <BarRow key={p.priority} label={PRIORITY_META[p.priority].label} value={p.count} max={maxPrio} color={PRIORITY_META[p.priority].color} delay={i * 0.06} />
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-1 font-semibold">Workload</h2>
          <p className="mb-4 text-xs text-zinc-500">Open tasks per person, with overdue and completed in the last {data.days} days</p>
          {data.workload.length === 0 ? (
            <p className="text-sm text-zinc-500">No tasks yet.</p>
          ) : (
            <div className="space-y-4">
              {data.workload.map((w, i) => (
                <BarRow
                  key={w.userId ?? "none"}
                  icon={w.userId === null ? <span className="flex h-5 w-5 items-center justify-center rounded-full border border-dashed border-white/20 text-zinc-500"><UserRound size={10} /></span> : <Avatar name={w.name} userId={w.userId} size={20} />}
                  label={
                    w.userId !== null && (me.role === "admin" || me.id === w.userId) ? (
                      <Link href={`/reports/people/${w.userId}`} className="transition-colors hover:text-white hover:underline" title={`See ${w.name}'s activity`}>{w.name}</Link>
                    ) : w.name
                  }
                  value={w.open}
                  max={maxLoad}
                  color={SERIES.created}
                  delay={i * 0.05}
                  suffix={
                    <span className="flex gap-2 text-xs tabular-nums text-zinc-500">
                      {w.overdue > 0 && <span className="text-red-300" title="Overdue">{w.overdue} overdue</span>}
                      <span title={`Completed in the last ${data.days} days`}>{w.completed} done</span>
                    </span>
                  }
                />
              ))}
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Projects</h2>
          {data.projectStats.length === 0 ? (
            <p className="text-sm text-zinc-500">No projects yet.</p>
          ) : (
            <ul className="space-y-1">
              {data.projectStats.map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                  <Link href={`/projects/${p.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.04]">
                    <Ring value={p.total ? p.done / p.total : 0} color={color(p.color).hex} />
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span style={{ color: color(p.color).hex }}><DynamicProjectIcon name={p.icon} size={15} /></span>
                      <span className="truncate text-sm font-medium">{p.name}</span>
                    </span>
                    <span className="grid grid-cols-3 gap-4 text-right text-xs tabular-nums">
                      <span><b className="block text-sm font-medium text-zinc-100">{p.open}</b><span className="text-zinc-500">open</span></span>
                      <span><b className={cn("block text-sm font-medium", p.overdue ? "text-red-300" : "text-zinc-100")}>{p.overdue}</b><span className="text-zinc-500">overdue</span></span>
                      <span><b className="block text-sm font-medium text-zinc-100">{p.completed}</b><span className="text-zinc-500">done</span></span>
                    </span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </ReportFilters>
  );
}

function Stat({ icon: Icon, label, value, note }: { icon: typeof Clock; label: string; value: string; note: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-300"><Icon size={16} /></span>
      <div>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        <p className="text-sm text-zinc-300">{label}</p>
        <p className="text-xs text-zinc-500">{note}</p>
      </div>
    </div>
  );
}
