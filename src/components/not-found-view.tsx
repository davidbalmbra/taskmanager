"use client";

import { motion } from "motion/react";
import { ArrowLeft, Compass, LayoutDashboard } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

/** The 404 page, in the active theme. `inApp` keeps it compact inside the sidebar layout. */
export function NotFoundView({ inApp = false }: { inApp?: boolean }) {
  const router = useRouter();
  return (
    <div className={inApp ? "flex min-h-[70vh] items-center justify-center" : "relative flex min-h-screen items-center justify-center p-6"}>
      <div className="text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-xl shadow-violet-500/30"
        >
          <motion.span animate={{ rotate: [0, 25, -15, 0] }} transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}>
            <Compass size={30} className="text-on-accent" />
          </motion.span>
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 160, damping: 18 }}
          className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-violet-400 bg-clip-text text-8xl font-bold tracking-tighter text-transparent sm:text-9xl"
        >
          404
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="mt-3 text-lg font-medium text-zinc-100">
          This page wandered off.
        </motion.p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mx-auto mt-1 max-w-sm text-sm text-zinc-400">
          The link may be old, or the task or project was moved, archived or deleted. It could also be somewhere you don&rsquo;t have access to.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="mt-7 flex justify-center gap-2">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft size={16} /> Go back
          </Button>
          <Button onClick={() => router.push("/dashboard")}>
            <LayoutDashboard size={16} /> Dashboard
          </Button>
        </motion.div>
      </div>
    </div>
  );
}
