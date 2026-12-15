"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { CheckSquare, FolderKanban, LayoutDashboard, LogOut, Settings, UserRound, Users } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, cn } from "./ui";
import { color } from "@/lib/colors";
import type { SessionUser } from "@/lib/auth";

type NavProject = { id: string; name: string; color: string; icon: React.ReactNode };

export function Sidebar({ user, appName, projects }: { user: SessionUser; appName: string; projects: NavProject[] }) {
  const pathname = usePathname();
  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/personal", label: "Personal tasks", icon: UserRound },
    { href: "/projects", label: "Projects", icon: FolderKanban },
    ...(user.role === "admin" ? [{ href: "/admin/users", label: "Users", icon: Users }] : []),
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <aside className="sticky top-0 z-10 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.06] bg-zinc-950/60 p-4 backdrop-blur-xl md:flex">
      <Link href="/dashboard" className="mb-8 flex items-center gap-3 px-2 pt-2">
        <motion.span
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/30"
          whileHover={{ rotate: 12, scale: 1.08 }}
        >
          <CheckSquare size={18} className="text-on-accent" />
        </motion.span>
        <span className="truncate font-semibold tracking-tight">{appName}</span>
      </Link>

      <nav className="space-y-1">
        {nav.map((item) => {
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href) && !/^\/projects\/[0-9a-f]{8}-/.test(pathname));
          return (
            <Link key={item.href} href={item.href} className="relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm">
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.07]"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <item.icon size={17} className={cn("relative", active ? "text-violet-300" : "text-zinc-500")} />
              <span className={cn("relative", active ? "text-white" : "text-zinc-400")}>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {projects.length > 0 && (
        <div className="mt-8 min-h-0 flex-1 overflow-y-auto">
          <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-600">Projects</p>
          <div className="space-y-0.5">
            {projects.map((p, i) => {
                            const active = pathname === `/projects/${p.id}` || pathname.startsWith(`/projects/${p.id}/`);
              return (
                <motion.div key={p.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}>
                  <Link href={`/projects/${p.id}`} className="group relative flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm">
                    {active && (
                      <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.07]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                    )}
                    <span className="relative flex transition-transform group-hover:scale-125" style={{ color: color(p.color).hex }}>{p.icon}</span>
                    <span className={cn("relative truncate", active ? "text-white" : "text-zinc-400 group-hover:text-zinc-200")}>{p.name}</span>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
        <Avatar name={user.name} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-zinc-500">{user.role === "admin" ? "Admin" : "Member"}</p>
        </div>
        <form action={logoutAction}>
          <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white" title="Sign out">
            <LogOut size={16} />
          </motion.button>
        </form>
      </div>
    </aside>
  );
}
