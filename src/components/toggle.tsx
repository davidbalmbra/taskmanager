"use client";

import { motion } from "motion/react";
import { cn } from "@/components/ui";

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="flex cursor-pointer items-center gap-3 text-sm">
      <span className={cn("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-gradient-to-r from-violet-500 to-fuchsia-500" : "bg-white/10")}>
        <motion.span
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
          animate={{ left: checked ? 22 : 2 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        />
      </span>
      {label}
    </button>
  );
}
