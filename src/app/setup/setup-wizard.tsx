"use client";

import { AnimatePresence, motion } from "motion/react";
import { startTransition, useActionState, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Rocket, ShieldCheck, Sparkles } from "lucide-react";
import { setupAction } from "@/app/actions/auth";
import { Button, Card, Input, Label } from "@/components/ui";
import { FormError, Spinner, spring } from "@/components/motion";

const STEPS = ["Welcome", "Workspace", "Admin account", "Finish"] as const;

export function SetupWizard() {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [state, action, pending] = useActionState(setupAction, undefined);
  const [localError, setLocalError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const go = (to: number) => {
    // Validate the visible step's fields before moving on.
    if (to > step && formRef.current) {
      const fields = formRef.current.querySelectorAll<HTMLInputElement>(`[data-step="${step}"] input`);
      for (const f of fields) {
        if (!f.reportValidity()) return;
      }
      if (step === 2) {
        const fd = new FormData(formRef.current);
        if (fd.get("password") !== fd.get("confirm")) {
          setLocalError("Passwords don't match");
          return;
        }
      }
    }
    setLocalError(null);
    setDir(to > step ? 1 : -1);
    setStep(to);
  };

  return (
    <div className="w-full max-w-lg">
      {/* Progress */}
      <div className="mb-6 flex items-center justify-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <motion.div
              className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
              animate={{
                background: i <= step ? "linear-gradient(135deg,var(--color-violet-500),var(--color-fuchsia-500))" : "color-mix(in oklab, var(--color-white) 6%, transparent)",
                scale: i === step ? 1.15 : 1,
                color: i <= step ? "var(--color-on-accent)" : "var(--color-zinc-500)",
              }}
              transition={spring}
            >
              {i < step ? <Check size={14} /> : i + 1}
            </motion.div>
            {i < STEPS.length - 1 && (
              <div className="h-0.5 w-10 overflow-hidden rounded bg-white/10">
                <motion.div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                  animate={{ width: i < step ? "100%" : "0%" }}
                  transition={{ duration: 0.4 }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <Card className="overflow-hidden p-8">
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            // Enter on an earlier step moves forward instead of submitting.
            if (step < STEPS.length - 1) {
              go(step + 1);
              return;
            }
            setLocalError(null);
            const data = new FormData(e.currentTarget);
            startTransition(() => action(data));
          }}
        >
          <div className="relative min-h-[340px]">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div
                key={step}
                custom={dir}
                initial={{ opacity: 0, x: dir * 60, filter: "blur(8px)" }}
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, x: dir * -60, filter: "blur(8px)" }}
                transition={spring}
              >
                {step === 0 && (
                  <div className="flex flex-col items-center pt-6 text-center">
                    <motion.div
                      className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-2xl shadow-violet-500/40"
                      animate={{ rotate: [0, -6, 6, 0], y: [0, -6, 0] }}
                      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                    >
                      <Sparkles className="text-on-accent" size={36} />
                    </motion.div>
                    <h1 className="text-3xl font-semibold tracking-tight">
                      Welcome to <span className="text-shimmer">Taskmanager</span>
                    </h1>
                    <p className="mt-3 max-w-sm text-zinc-400">
                      Let&apos;s get your workspace ready. This takes about a minute, and you&apos;ll only see it once.
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Inputs stay mounted so their values survive step changes. */}
            <div data-step={1} className={step === 1 ? "space-y-5" : "hidden"}>
              <StepHeader icon={<Rocket size={20} />} title="Name your workspace" text="This appears in the sidebar and in emails." />
              <div>
                <Label htmlFor="appName">Workspace name</Label>
                <Input id="appName" name="appName" required maxLength={60} defaultValue="Taskmanager" autoFocus />
              </div>
            </div>

            <div data-step={2} className={step === 2 ? "space-y-4" : "hidden"}>
              <StepHeader icon={<ShieldCheck size={20} />} title="Create the admin account" text="You'll use this to sign in and add your team." />
              <div>
                <Label htmlFor="name">Your name</Label>
                <Input id="name" name="name" required maxLength={80} autoComplete="name" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required autoComplete="email" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
                </div>
                <div>
                  <Label htmlFor="confirm">Confirm</Label>
                  <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
                </div>
              </div>
            </div>

            {step === 3 && (
              <motion.div
                className="flex flex-col items-center pt-8 text-center"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={spring}
              >
                <motion.div
                  className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-cyan-400 shadow-2xl shadow-emerald-500/30"
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ ...spring, delay: 0.1 }}
                >
                  <Check className="text-on-accent" size={40} strokeWidth={3} />
                </motion.div>
                <h2 className="text-2xl font-semibold">All set</h2>
                <p className="mt-2 text-zinc-400">Create your workspace and jump straight into the dashboard.</p>
              </motion.div>
            )}

            <div className="mt-4">
              <FormError message={localError ?? state?.error} />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between">
            {step > 0 ? (
              <Button type="button" variant="ghost" onClick={() => go(step - 1)}>
                <ArrowLeft size={16} /> Back
              </Button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <Button key="next" type="button" onClick={() => go(step + 1)}>
                {step === 0 ? "Get started" : "Continue"} <ArrowRight size={16} />
              </Button>
            ) : (
              <Button key="submit" type="submit" disabled={pending}>
                {pending ? <Spinner /> : <Rocket size={16} />} Create workspace
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}

function StepHeader({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="mb-6">
      <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">{icon}</div>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-400">{text}</p>
    </div>
  );
}
