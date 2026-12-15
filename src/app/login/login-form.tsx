"use client";

import { motion } from "motion/react";
import { useFormAction } from "@/components/use-form-action";
import { LogIn, Mail, Lock, CheckSquare } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { Button, Card, Input, Label } from "@/components/ui";
import { FormError, Spinner, spring } from "@/components/motion";

export function LoginForm({ appName, next }: { appName: string; next?: string | null }) {
  const [state, onSubmit, pending] = useFormAction(loginAction);
  return (
    <motion.div
      className="w-full max-w-sm"
      initial={{ opacity: 0, y: 30, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={spring}
    >
      <div className="mb-8 flex flex-col items-center text-center">
        <motion.div
          className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-2xl shadow-violet-500/40"
          initial={{ rotate: -180, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          <CheckSquare className="text-on-accent" size={26} />
        </motion.div>
        <motion.h1
          className="text-2xl font-semibold tracking-tight"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.2 }}
        >
          Sign in to <span className="text-shimmer">{appName}</span>
        </motion.h1>
      </div>
      <Card className="p-7">
        <form onSubmit={onSubmit} className="space-y-4">
          {next && <input type="hidden" name="next" value={next} />}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.25 }}>
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input id="email" name="email" type="email" required autoComplete="email" autoFocus className="pl-10" />
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.32 }}>
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input id="password" name="password" type="password" required autoComplete="current-password" className="pl-10" />
            </div>
          </motion.div>
          <FormError message={state?.error} />
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.4 }}>
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? <Spinner /> : <LogIn size={16} />} Sign in
            </Button>
          </motion.div>
        </form>
      </Card>
      <p className="mt-6 text-center text-xs text-zinc-500">Need an account? Ask your workspace admin.</p>
    </motion.div>
  );
}
