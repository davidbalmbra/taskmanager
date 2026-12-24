"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, cn } from "@/components/ui";

export function CopyLink({ url, className, label = "Copy link" }: { url: string; className?: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(url);
      else {
        // Plain-http addresses on a local network have no clipboard API.
        const t = document.createElement("textarea");
        t.value = url;
        t.style.position = "fixed";
        document.body.append(t);
        t.select();
        const ok = document.execCommand("copy");
        t.remove();
        if (!ok) throw new Error();
      }
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <Button type="button" variant="subtle" onClick={copy} className={cn("overflow-hidden", className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={state} className="flex items-center gap-2" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -18, opacity: 0 }} transition={{ duration: 0.14 }}>
          {state === "copied" ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
          {state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : label}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}
