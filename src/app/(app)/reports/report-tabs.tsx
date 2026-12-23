"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { BarChart3, UserRound, Users } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/components/ui";

/** Switches between the workspace report and the per-person ones. Members only have their own. */
export function ReportTabs({ me }: { me: SessionUser }) {
  const onPeople = usePathname().startsWith("/reports/people");
  const tabs = [
    { href: "/reports", label: "Overview", icon: BarChart3, on: !onPeople },
    me.role === "admin"
      ? { href: "/reports/people", label: "People", icon: Users, on: onPeople }
      : { href: `/reports/people/${me.id}`, label: "My activity", icon: UserRound, on: onPeople },
  ];
  return (
    <nav aria-label="Reports" className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={cn("relative rounded-lg px-3.5 py-1.5 text-sm transition-colors", t.on ? "text-white" : "text-zinc-400 hover:text-zinc-200")}
        >
          {t.on && <motion.span layoutId="report-tab" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
          <span className="relative flex items-center gap-2"><t.icon size={15} /> {t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
