"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { motion } from "motion/react";
import { Download, Layers } from "lucide-react";
import { RANGES } from "@/lib/reports-shared";
import { color } from "@/lib/colors";
import { cn } from "@/components/ui";
import { SelectMenu } from "@/components/popover";
import { Spinner } from "@/components/motion";
import { DynamicProjectIcon } from "@/components/dynamic-project-icon";
import { saveReportFiltersAction } from "@/app/actions/prefs";

type Project = { id: string; name: string; color: string; icon: string };

/**
 * The filter row every report shares: date range, project, and an optional CSV link. The choice
 * lives in the address and is remembered per user. Dims the report while the new one loads.
 */
export function ReportFilters({ path, days, projectId, projects, exportHref, lead, children }: { path: string; days: number; projectId: string | null; projects: Project[]; exportHref?: string; lead?: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState(days);
  const shown = pending ? picked : days;
  const go = (d: number, project: string | null) => {
    void saveReportFiltersAction({ days: d, project });
    setPicked(d);
    start(() => router.push(`${path}?days=${d}${project ? `&project=${project}` : ""}`, { scroll: false }));
  };
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {lead}
        <div className="relative flex rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Date range">
          {RANGES.map((d) => (
            <button
              key={d}
              role="tab"
              aria-selected={shown === d}
              onClick={() => go(d, projectId)}
              className={cn("relative cursor-pointer rounded-lg px-3 py-1.5 text-sm", shown === d ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
            >
              {shown === d && <motion.span layoutId="range-pill" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
              <span className="relative">{d} days</span>
            </button>
          ))}
        </div>
        <div className="w-56">
          <SelectMenu
            label="Project"
            value={projectId ?? ""}
            onChange={(v) => go(days, v || null)}
            width={240}
            className="py-2"
            options={[
              { value: "", label: "All projects", icon: <Layers size={14} className="text-zinc-400" /> },
              ...projects.map((p) => ({
                value: p.id,
                label: p.name,
                icon: <span style={{ color: color(p.color).hex }}><DynamicProjectIcon name={p.icon} size={14} /></span>,
              })),
            ]}
          />
        </div>
        {pending && <Spinner />}
        {exportHref && (
          <a
            href={exportHref}
            className="ml-auto inline-flex items-center gap-2 rounded-xl border border-white/10 px-3.5 py-2 text-sm text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
          >
            <Download size={15} /> Export CSV
          </a>
        )}
      </div>
      <div className={cn("transition-opacity", pending && "opacity-60")}>{children}</div>
    </>
  );
}
