"use client";

import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { AppWindow, Contact, DatabaseBackup, ListChecks, Mail, MoreHorizontal, Palette, Sparkles, UserRound } from "lucide-react";
import { PopoverPanel, menuKeys, usePopover } from "@/components/popover";
import type { Status } from "@/lib/db/schema";
import { StatusesPanel } from "./statuses-panel";
import type { ThemeWithSource } from "@/lib/themes/types";
import { cn } from "@/components/ui";
import { WorkspacePanel } from "./workspace-panel";
import { AppearancePanel } from "./appearance-panel";
import { AccountPanel } from "./account-panel";
import { EmailPanel, type EmailPanelProps } from "./email-panel";
import type { NotifyPrefs } from "@/lib/email/config-types";
import { ClaudePanel, type ClaudePanelProps } from "./claude-panel";
import { BackupsPanel, type BackupsPanelProps } from "./backups-panel";
import { PeoplePanel, type PagesProps, type Person } from "./people-panel";

type Props = {
  initialTab?: string;
  isAdmin: boolean;
  appName: string;
  me: { id: number; name: string; email: string; theme: string | null };
  themes: ThemeWithSource[];
  defaultThemeId: string;
  allowUserThemes: boolean;
  statuses: Status[];
  taskCounts: Record<number, number>;
  email: EmailPanelProps | null;
  notify: { prefs: NotifyPrefs; emailOn: boolean; events: Record<keyof NotifyPrefs, boolean> };
  claude: ClaudePanelProps;
  people: Person[];
  backups: BackupsPanelProps | null;
  pages: PagesProps | null;
};

export function SettingsView(props: Props) {
  const tabs = [
    ...(props.isAdmin ? [{ id: "application", label: "Application", icon: AppWindow }] : []),
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "account", label: "My account", icon: UserRound },
    { id: "people", label: "People", icon: Contact },
    { id: "claude", label: "Claude & API", icon: Sparkles },
    ...(props.isAdmin
      ? [
          { id: "statuses", label: "Statuses", icon: ListChecks },
          { id: "email", label: "Email", icon: Mail },
          { id: "backups", label: "Backups", icon: DatabaseBackup },
        ]
      : []),
  ];
  const [tab, setTab] = useState(tabs.some((t) => t.id === props.initialTab) ? props.initialTab! : tabs[0].id);

  return (
    <div>
      <TabBar tabs={tabs} tab={tab} onPick={(id) => {
        setTab(id);
        window.history.replaceState(null, "", `/settings/${id}`);
      }} />

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          {tab === "appearance" && (
            <AppearancePanel
              isAdmin={props.isAdmin}
              themes={props.themes}
              myThemeId={props.me.theme}
              defaultThemeId={props.defaultThemeId}
              allowUserThemes={props.allowUserThemes}
            />
          )}
          {tab === "account" && <AccountPanel me={props.me} notify={props.notify} />}
          {tab === "people" && <PeoplePanel people={props.people} isAdmin={props.isAdmin} pages={props.pages} />}
          {tab === "claude" && <ClaudePanel {...props.claude} />}
          {tab === "application" && <WorkspacePanel appName={props.appName} />}
          {tab === "statuses" && <StatusesPanel statuses={props.statuses} taskCounts={props.taskCounts} />}
          {tab === "email" && props.email && <EmailPanel {...props.email} />}
          {tab === "backups" && props.backups && <BackupsPanel {...props.backups} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

type Tab = { id: string; label: string; icon: typeof Palette };

/**
 * The settings tabs on one line. Tabs that don't fit move, from the end, into a "More" menu,
 * which only shows when something is in it. The chosen tab always stays visible.
 */
function TabBar({ tabs, tab, onPick }: { tabs: Tab[]; tab: string; onPick: (id: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(tabs.length);

  useLayoutEffect(() => {
    const el = wrap.current;
    const m = measure.current;
    if (!el || !m) return;
    const fit = () => {
      const widths = [...m.children].map((c) => (c as HTMLElement).offsetWidth);
      const more = widths.pop() ?? 0; // the last measured child is the More button
      const gap = 4;
      const avail = el.clientWidth - 12; // padding
      const total = widths.reduce((a, w) => a + w + gap, 0);
      if (total <= avail) return setVisible(tabs.length);
      const chosen = tabs.findIndex((t) => t.id === tab);
      let used = more + gap;
      let n = 0;
      for (let i = 0; i < widths.length; i++) {
        // Leave room for the chosen tab if it would otherwise be hidden.
        const reserve = chosen > i ? widths[chosen] + gap : 0;
        if (used + widths[i] + gap + (i === chosen ? 0 : reserve) > avail) break;
        used += widths[i] + gap;
        n++;
      }
      setVisible(Math.max(n, 0));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabs, tab]);

  const shown = tabs.slice(0, visible);
  const chosen = tabs.find((t) => t.id === tab);
  // Keep the selected tab on the bar even when it would have overflowed.
  if (chosen && !shown.includes(chosen)) shown.push(chosen);
  const hidden = tabs.filter((t) => !shown.includes(t));

  return (
    <div ref={wrap} className="relative mb-8">
      {/* Invisible copy of every tab plus the More button, to measure their natural widths. */}
      <div ref={measure} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex gap-1 whitespace-nowrap">
        {tabs.map((t) => <TabButton key={t.id} t={t} active={false} onClick={() => {}} />)}
        <span className="flex items-center gap-2 px-4 py-2 text-sm"><MoreHorizontal size={15} /> More</span>
      </div>
      <div className="inline-flex max-w-full gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5">
        {shown.map((t) => <TabButton key={t.id} t={t} active={tab === t.id} onClick={() => onPick(t.id)} />)}
        {hidden.length > 0 && <MoreMenu tabs={hidden} onPick={onPick} />}
      </div>
    </div>
  );
}

function TabButton({ t, active, onClick }: { t: Tab; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm">
      {active && (
        <motion.span
          layoutId="settings-tab"
          className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/25"
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      <t.icon size={15} className={cn("relative", active ? "text-on-accent" : "text-zinc-500")} />
      <span className={cn("relative", active ? "text-on-accent" : "text-zinc-400")}>{t.label}</span>
    </button>
  );
}

function MoreMenu({ tabs, onPick }: { tabs: Tab[]; onPick: (id: string) => void }) {
  const pop = usePopover({ width: 200, align: "end" });
  const { setTrigger, open, close } = pop;
  return (
    <>
      <button
        ref={setTrigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          pop.setOpen((o) => !o);
        }}
        className={cn("flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm text-zinc-400 transition-colors hover:bg-white/5 hover:text-white", open && "bg-white/5 text-white")}
      >
        <MoreHorizontal size={15} /> More
      </button>
      <PopoverPanel pop={pop} label="More settings">
        <div className="p-1" onKeyDown={menuKeys}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitem"
              data-menu-item=""
              onClick={() => {
                close(true);
                onPick(t.id);
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-300 outline-none hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.08]"
            >
              <t.icon size={15} className="text-zinc-500" /> {t.label}
            </button>
          ))}
        </div>
      </PopoverPanel>
    </>
  );
}
