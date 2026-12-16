"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AppWindow, ListChecks, Mail, Palette, Sparkles, UserRound } from "lucide-react";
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
};

export function SettingsView(props: Props) {
  const tabs = [
    ...(props.isAdmin ? [{ id: "application", label: "Application", icon: AppWindow }] : []),
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "account", label: "My account", icon: UserRound },
    { id: "claude", label: "Claude & API", icon: Sparkles },
    ...(props.isAdmin
      ? [
          { id: "statuses", label: "Statuses", icon: ListChecks },
          { id: "email", label: "Email", icon: Mail },
        ]
      : []),
  ];
  const [tab, setTab] = useState(tabs.some((t) => t.id === props.initialTab) ? props.initialTab! : tabs[0].id);

  return (
    <div>
      <div className="mb-8 flex gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5 sm:inline-flex">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              window.history.replaceState(null, "", `/settings/${t.id}`);
            }}
            className="relative flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm"
          >
            {tab === t.id && (
              <motion.span
                layoutId="settings-tab"
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/25"
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            <t.icon size={15} className={cn("relative", tab === t.id ? "text-on-accent" : "text-zinc-500")} />
            <span className={cn("relative", tab === t.id ? "text-on-accent" : "text-zinc-400")}>{t.label}</span>
          </button>
        ))}
      </div>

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
          {tab === "claude" && <ClaudePanel {...props.claude} />}
          {tab === "application" && <WorkspacePanel appName={props.appName} />}
          {tab === "statuses" && <StatusesPanel statuses={props.statuses} taskCounts={props.taskCounts} />}
          {tab === "email" && props.email && <EmailPanel {...props.email} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
