"use client";

import { motion } from "motion/react";
import { ArrowRight, CheckSquare, Lock, UserRound } from "lucide-react";
import { useFormAction } from "@/components/use-form-action";
import { acceptInviteAction, resetPasswordAction } from "@/app/actions/auth";
import { Button, Card, Input, Label } from "@/components/ui";
import { FormError, Spinner, spring } from "@/components/motion";

type Props = {
  mode: "invite" | "reset";
  token: string;
  appName: string;
  email: string;
  /** Invites: who sent it and which projects they'll join. */
  inviterName?: string | null;
  projects?: string[];
};

export function SetPasswordForm({ mode, token, appName, email, inviterName, projects = [] }: Props) {
  const [state, onSubmit, pending] = useFormAction(mode === "invite" ? acceptInviteAction : resetPasswordAction);
  const step = (i: number) => ({ initial: { opacity: 0, x: -20 }, animate: { opacity: 1, x: 0 }, transition: { ...spring, delay: 0.25 + i * 0.07 } });
  return (
    <motion.div className="w-full max-w-sm" initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
      <div className="mb-8 flex flex-col items-center text-center">
        <motion.div
          className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-2xl shadow-violet-500/40"
          initial={{ rotate: -180, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          <CheckSquare className="text-on-accent" size={26} />
        </motion.div>
        <motion.h1 className="text-2xl font-semibold tracking-tight" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.2 }}>
          {mode === "invite" ? (
            <>
              Join <span className="text-shimmer">{appName}</span>
            </>
          ) : (
            "Choose a new password"
          )}
        </motion.h1>
        <motion.p className="mt-2 text-sm text-zinc-400" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          {mode === "invite" ? (inviterName ? `${inviterName} invited you. ` : "") + "Pick your name and a password." : `For ${email}`}
        </motion.p>
        {projects.length > 0 && (
          <motion.div className="mt-3 flex flex-wrap justify-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>
            {projects.map((p) => (
              <span key={p} className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-zinc-300">{p}</span>
            ))}
          </motion.div>
        )}
      </div>
      <Card className="p-7">
        <form onSubmit={onSubmit} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          {mode === "invite" && (
            <>
              <motion.div {...step(0)}>
                <Label htmlFor="iv-email">Email</Label>
                <Input id="iv-email" value={email} readOnly disabled className="opacity-70" />
              </motion.div>
              <motion.div {...step(1)}>
                <Label htmlFor="iv-name">Full name</Label>
                <div className="relative">
                  <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <Input id="iv-name" name="name" required autoFocus autoComplete="name" className="pl-10" maxLength={80} />
                </div>
              </motion.div>
            </>
          )}
          <motion.div {...step(2)}>
            <Label htmlFor="iv-password">{mode === "invite" ? "Password" : "New password"}</Label>
            <div className="relative">
              <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input id="iv-password" name="password" type="password" required minLength={8} autoComplete="new-password" autoFocus={mode === "reset"} className="pl-10" />
            </div>
          </motion.div>
          <motion.div {...step(3)}>
            <Label htmlFor="iv-confirm">Confirm password</Label>
            <div className="relative">
              <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input id="iv-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className="pl-10" />
            </div>
          </motion.div>
          <FormError message={state?.error} />
          <motion.div {...step(4)}>
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? <Spinner /> : <ArrowRight size={16} />} {mode === "invite" ? "Create my account" : "Save and sign in"}
            </Button>
          </motion.div>
        </form>
      </Card>
    </motion.div>
  );
}
