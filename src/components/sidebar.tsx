"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, CheckSquare, FolderKanban, LayoutDashboard, LogOut, Menu, Settings, Tv, UserRound, Users, X } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, cn } from "./ui";
import { NotificationBell } from "./notifications/bell";
import { color } from "@/lib/colors";
import type { SessionUser } from "@/lib/auth";

type NavProject = { id: string; name: string; color: string; open: number; icon: React.ReactNode };
/** Numbers shown next to the main links: open personal tasks, active projects and active users. */
type NavCounts = { personal: number; projects: number; users: number };
type SidebarProps = { user: SessionUser; appName: string; projects: NavProject[]; counts: NavCounts };

/** The little round number next to a link. It pops when the number changes. */
function CountPill({ n, active, title }: { n: number; active: boolean; title: string }) {
  if (n <= 0) return null;
  return (
    <motion.span
      key={n}
      initial={{ scale: 1.35 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 500, damping: 18 }}
      className={cn(
        "relative ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-medium leading-none tabular-nums transition-colors",
        active ? "bg-white/[0.12] text-zinc-100" : "bg-white/[0.06] text-zinc-400 group-hover:text-zinc-200",
      )}
      title={title}
    >
      {n}
    </motion.span>
  );
}

export function Sidebar(props: SidebarProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Close the mobile menu whenever the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 z-10 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.06] bg-zinc-950/60 p-4 backdrop-blur-xl md:flex">
        <SidebarBody {...props} pillId="nav-pill" bell />
      </aside>

      {/* Mobile: top bar with a hamburger that slides the same menu in from the left. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/[0.06] bg-zinc-950/80 px-4 backdrop-blur-xl md:hidden">
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => setOpen(true)}
          className="-ml-1.5 cursor-pointer rounded-lg p-1.5 text-zinc-300 hover:bg-white/5 hover:text-white"
          aria-label="Open menu"
          aria-expanded={open}
        >
          <Menu size={22} />
        </motion.button>
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500">
            <CheckSquare size={15} className="text-on-accent" />
          </span>
          <span className="truncate font-semibold tracking-tight">{props.appName}</span>
        </Link>
        <NotificationBell className="ml-auto" />
      </header>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 md:hidden">
            <motion.div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-label="Menu"
              className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/[0.08] bg-zinc-950 p-4 shadow-2xl"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <button
                onClick={() => setOpen(false)}
                className="absolute right-3 top-4 cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white"
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
              <SidebarBody {...props} pillId="nav-pill-mobile" />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

function SidebarBody({ user, appName, projects, counts, pillId, bell }: SidebarProps & { pillId: string; bell?: boolean }) {
  const pathname = usePathname();
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const nav: { href: string; label: string; icon: typeof LayoutDashboard; count?: number; countTitle?: string }[] = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/personal", label: "Personal tasks", icon: UserRound, count: counts.personal, countTitle: plural(counts.personal, "open task") },
    { href: "/projects", label: "Projects", icon: FolderKanban, count: counts.projects, countTitle: plural(counts.projects, "active project") },
    { href: "/reports", label: "Reports", icon: BarChart3 },
    ...(user.role === "admin" ? [{ href: "/wallboards", label: "Wallboards", icon: Tv }] : []),
    ...(user.role === "admin" ? [{ href: "/admin/users", label: "Users", icon: Users, count: counts.users, countTitle: plural(counts.users, "active user") }] : []),
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <>
      <div className="mb-8 flex items-center gap-2 pt-2">
      <Link href="/dashboard" className="flex min-w-0 flex-1 items-center gap-3 px-2">
        <motion.span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/30"
          whileHover={{ rotate: 12, scale: 1.08 }}
        >
          <CheckSquare size={18} className="text-on-accent" />
        </motion.span>
        <span className="truncate font-semibold tracking-tight">{appName}</span>
      </Link>
      {bell && <NotificationBell />}
      </div>

      <nav className="space-y-1">
        {nav.map((item) => {
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href) && !/^\/projects\/[0-9a-f]{8}-/.test(pathname));
          return (
            <Link key={item.href} href={item.href} className="group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm">
              {active && (
                <motion.span
                  layoutId={pillId}
                  className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.07]"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <item.icon size={17} className={cn("relative", active ? "text-violet-300" : "text-zinc-500")} />
              <span className={cn("relative", active ? "text-white" : "text-zinc-400 group-hover:text-zinc-200")}>{item.label}</span>
              {item.count !== undefined && <CountPill n={item.count} active={active} title={item.countTitle ?? ""} />}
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
                      <motion.span layoutId={pillId} className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.07]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                    )}
                    <span className="relative flex transition-transform group-hover:scale-125" style={{ color: color(p.color).hex }}>{p.icon}</span>
                    <span className={cn("relative min-w-0 flex-1 truncate", active ? "text-white" : "text-zinc-400 group-hover:text-zinc-200")}>{p.name}</span>
                    <CountPill n={p.open} active={active} title={plural(p.open, "open task")} />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
        <Avatar name={user.name} userId={user.id} size={34} />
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
    </>
  );
}
