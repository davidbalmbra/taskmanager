"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { BellOff, BellRing, CheckSquare } from "lucide-react";
import { setUnsubscribedAction } from "@/app/actions/requesters";
import { Button, Card } from "@/components/ui";
import { FormError, Spinner, spring } from "@/components/motion";

/** The page behind the unsubscribe link in requester emails: confirm first, with a way back. */
export function UnsubscribeCard({ token, appName, name, email, unsubscribed }: { token: string; appName: string; name: string; email: string; unsubscribed: boolean }) {
  const [off, setOff] = useState(unsubscribed);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (next: boolean) =>
    start(async () => {
      const r = await setUnsubscribedAction(token, next);
      if (r.error) return setError(r.error);
      setError(null);
      setOff(next);
    });

  return (
    <motion.div className="w-full max-w-sm" initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
      <div className="mb-6 flex flex-col items-center text-center">
        <motion.div
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-2xl shadow-violet-500/40"
          initial={{ rotate: -180, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          <CheckSquare className="text-on-accent" size={26} />
        </motion.div>
        <h1 className="text-xl font-semibold tracking-tight">{appName}</h1>
      </div>
      <Card className="p-7 text-center">
        <AnimatePresence mode="wait" initial={false}>
          {off ? (
            <motion.div key="off" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300"><BellOff size={20} /></span>
              <p className="font-medium">You&apos;re unsubscribed</p>
              <p className="mt-2 text-sm text-zinc-400">We won&apos;t email {email} about tasks you&apos;ve requested any more.</p>
              <Button variant="ghost" className="mt-5 w-full justify-center" disabled={pending} onClick={() => set(false)}>
                {pending ? <Spinner /> : <BellRing size={14} />} Changed your mind? Subscribe again
              </Button>
            </motion.div>
          ) : (
            <motion.div key="on" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <p className="font-medium">Stop task update emails?</p>
              <p className="mt-2 text-sm text-zinc-400">
                Hi {name.split(" ")[0]}. You get an email at <span className="text-zinc-200">{email}</span> when a task you requested moves on.
              </p>
              <Button className="mt-5 w-full justify-center" disabled={pending} onClick={() => set(true)}>
                {pending ? <Spinner /> : <BellOff size={14} />} Yes, unsubscribe me
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
        <FormError message={error} className="mt-3" />
      </Card>
    </motion.div>
  );
}
