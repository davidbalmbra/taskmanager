"use client";

import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, CheckSquare, Eye, Link2, PencilLine, ShieldCheck } from "lucide-react";
import { Button, Card, cn } from "@/components/ui";
import { FormError, Spinner, spring } from "@/components/motion";
import { decideAuthorizeAction } from "@/app/actions/oauth";
import type { AuthorizeParams } from "./page";

type Scope = "read" | "write";

export function ConsentForm(props: {
  appName: string;
  clientName: string;
  redirectHost: string;
  user: { name: string; email: string };
  defaultScope: Scope;
  params: AuthorizeParams;
}) {
  const [scope, setScope] = useState<Scope>(props.defaultScope);
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState<string>();

  const decide = (allow: boolean) => {
    setChoice(allow ? "allow" : "deny");
    setError(undefined);
    start(async () => {
      const r = await decideAuthorizeAction(props.params, { allow, scope });
      if (r.url) window.location.assign(r.url);
      else setError(r.error);
    });
  };

  const options: { id: Scope; title: string; text: string; icon: typeof Eye }[] = [
    { id: "write", title: "Read and make changes", text: "See your projects and tasks, add and update tasks, and comment.", icon: PencilLine },
    { id: "read", title: "Read only", text: "See your projects and tasks, but change nothing.", icon: Eye },
  ];

  return (
    <motion.div className="relative w-full max-w-md" initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
      <div className="mb-7 flex items-center justify-center gap-3">
        <motion.div
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-lg font-semibold"
          initial={{ x: 30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          {props.clientName.slice(0, 1).toUpperCase()}
        </motion.div>
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.25 }} className="text-zinc-500">
          <Link2 size={18} />
        </motion.div>
        <motion.div
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-2xl shadow-violet-500/40"
          initial={{ x: -30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          <CheckSquare className="text-on-accent" size={22} />
        </motion.div>
      </div>
      <Card className="p-7">
        <h1 className="text-center text-xl font-semibold tracking-tight">
          Connect <span className="text-shimmer">{props.clientName}</span> to {props.appName}?
        </h1>
        <p className="mt-2 text-center text-sm text-zinc-400">
          It will act as <span className="text-zinc-200">{props.user.name}</span> ({props.user.email}) and only see the projects you can see.
        </p>

        <div role="radiogroup" aria-label="Access" className="mt-6 space-y-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={scope === o.id}
              onClick={() => setScope(o.id)}
              className={cn(
                "flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                scope === o.id ? "border-violet-400/50 bg-violet-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
              )}
            >
              <o.icon size={18} className={cn("mt-0.5 shrink-0", scope === o.id ? "text-violet-300" : "text-zinc-500")} />
              <span className="flex-1">
                <span className="block text-sm font-medium">{o.title}</span>
                <span className="block text-xs text-zinc-400">{o.text}</span>
              </span>
              <span className={cn("mt-0.5 flex h-5 w-5 items-center justify-center rounded-full border", scope === o.id ? "border-violet-400 bg-violet-500 text-on-accent" : "border-white/20")}>
                {scope === o.id && <Check size={12} />}
              </span>
            </button>
          ))}
        </div>

        <p className="mt-5 flex items-center gap-2 text-xs text-zinc-500">
          <ShieldCheck size={14} className="shrink-0" />
          You&apos;ll return to {props.redirectHost}. You can disconnect it any time in Settings › Claude &amp; API.
        </p>
        <FormError message={error} className="mt-4" />
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="subtle" disabled={pending} onClick={() => decide(false)}>
            {pending && choice === "deny" && <Spinner />} Cancel
          </Button>
          <Button disabled={pending} onClick={() => decide(true)}>
            {pending && choice === "allow" && <Spinner />} Allow
          </Button>
        </div>
      </Card>
    </motion.div>
  );
}
