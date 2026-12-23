"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PeopleReport, PersonSummary } from "@/lib/user-reports";
import { SERIES } from "@/lib/chart-colors";
import { Stagger, StaggerItem, TiltCard } from "@/components/motion";
import { CountUp, Sparkline } from "@/components/activity-charts";
import { Avatar, Badge, Card, cn } from "@/components/ui";
import { ReportFilters } from "../report-filters";
import { LastActive } from "./last-active";

export function PeopleView({ data }: { data: PeopleReport }) {
  const query = `?days=${data.days}${data.projectId ? `&project=${data.projectId}` : ""}`;
  return (
    <ReportFilters path="/reports/people" days={data.days} projectId={data.projectId} projects={data.projects}>
      <Stagger key={query} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.people.map((p, i) => (
          <StaggerItem key={p.id}>
            <TiltCard className="h-full">
              <Link href={`/reports/people/${p.id}${query}`} className="group block h-full rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                <PersonCard p={p} days={data.days} delay={i * 0.06} />
              </Link>
            </TiltCard>
          </StaggerItem>
        ))}
      </Stagger>
    </ReportFilters>
  );
}

function PersonCard({ p, days, delay }: { p: PersonSummary; days: number; delay: number }) {
  return (
    <Card className={cn("h-full p-5 transition-colors group-hover:border-violet-400/30", !p.active && "opacity-70")}>
      <div className="flex items-center gap-3">
        <Avatar name={p.name} userId={p.id} size={44} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-medium">
            <span className="truncate">{p.name}</span>
            {!p.active && <Badge className="bg-white/[0.06] text-zinc-400">Deactivated</Badge>}
          </p>
          <LastActive at={p.lastActive} className="text-xs text-zinc-500" />
        </div>
        <ArrowRight size={17} className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-violet-300" />
      </div>
      <div className="mt-5 flex items-end gap-4">
        <div>
          <CountUp value={p.actions} className="text-3xl font-semibold" />
          <p className="text-xs text-zinc-500">{p.actions === 1 ? "action" : "actions"} in {days} days</p>
        </div>
        <div className="min-w-0 flex-1"><Sparkline values={p.spark} color={SERIES.created} height={44} delay={0.2 + delay} /></div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4 text-sm">
        {[
          { label: "Completed", value: p.completed },
          { label: "Open now", value: p.open },
          { label: "Overdue", value: p.overdue, bad: p.overdue > 0 },
        ].map((x) => (
          <div key={x.label}>
            <dd className={cn("font-medium tabular-nums", x.bad ? "text-red-300" : "text-zinc-100")}>{x.value}</dd>
            <dt className="text-xs text-zinc-500">{x.label}</dt>
          </div>
        ))}
      </dl>
    </Card>
  );
}
