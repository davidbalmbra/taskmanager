"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { Button, Input } from "./ui";
import { Spinner } from "./motion";

/** Makes the person type a phrase (case-insensitive) before a risky action. */
export function TypeToConfirm({
  phrase, description, actionLabel, icon, danger, pending, onBack, onConfirm, backLabel = "Back",
}: {
  backLabel?: string;
  phrase: string;
  description: React.ReactNode;
  actionLabel: string;
  icon: React.ReactNode;
  danger?: boolean;
  pending: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === phrase.trim().toLowerCase();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (matches) onConfirm();
      }}
    >
      <div className="mb-5 flex gap-3">
        <motion.span
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 15 }}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? "bg-red-500/15 text-red-300" : "bg-amber-500/15 text-amber-300"}`}
        >
          <TriangleAlert size={18} />
        </motion.span>
        <p className="text-sm text-zinc-300">{description}</p>
      </div>
      <label htmlFor="confirm-phrase" className="mb-1.5 block text-sm text-zinc-400">
        Type <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-zinc-100">{phrase}</code> to continue.
      </label>
      <Input id="confirm-phrase" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" spellCheck={false} placeholder={phrase} />
      <div className="mt-6 flex items-center justify-between">
        <Button type="button" variant="ghost" onClick={onBack}>
          {backLabel === "Back" && <ArrowLeft size={15} />} {backLabel}
        </Button>
        <motion.div animate={{ scale: matches ? [1, 1.06, 1] : 1 }} transition={{ duration: 0.3 }}>
          <Button type="submit" variant={danger ? "danger" : "primary"} disabled={!matches || pending}>
            {pending ? <Spinner /> : icon} {actionLabel}
          </Button>
        </motion.div>
      </div>
    </form>
  );
}
