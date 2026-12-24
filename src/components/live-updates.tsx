"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Radio } from "lucide-react";
import { Avatar } from "./ui";
import { NOTIFY_EVENT, type NotifyEvent } from "./notifications/provider";

type LiveEvent = { scope: "project" | "workspace" | "user"; unread?: number; fresh?: boolean; projectId?: string; taskId?: string; actorId: number; actorName: string; text?: string };
type Toast = LiveEvent & { key: number };

/** Name of the window event other components listen to, e.g. to flash a changed task row. */
export const LIVE_EVENT = "tm-live";

/**
 * Keeps every open page in sync: listens to /api/events and refreshes the
 * server-rendered data when someone changes something you can see. Changes by
 * other people also pop up as a small toast.
 */
export function LiveUpdates({ meId }: { meId: number }) {
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stale = useRef(false);

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) {
        stale.current = true;
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 200);
    };
    const onVisible = () => {
      if (!document.hidden && stale.current) {
        stale.current = false;
        router.refresh();
      }
    };
    const es = new EventSource("/api/events");
    let dropped = false;
    const notify = (detail: NotifyEvent) => window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail }));
    es.onopen = () => {
      setConnected(true);
      // Catch up on anything missed while the connection was down.
      if (dropped) {
        refresh();
        notify({});
      }
      dropped = false;
    };
    es.onerror = () => {
      dropped = true;
      setConnected(false);
    };
    es.onmessage = (m) => {
      let e: LiveEvent;
      try {
        e = JSON.parse(m.data);
      } catch {
        return;
      }
      // Only the bell cares about these, so the page doesn't need to reload.
      if (e.scope === "user") return notify({ unread: e.unread, fresh: e.fresh });
      window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: e }));
      refresh();
      if (e.actorId !== meId && e.text) {
        const t = { ...e, key: Date.now() + Math.random() };
        setToasts((list) => [...list.slice(-2), t]);
        setTimeout(() => setToasts((list) => list.filter((x) => x.key !== t.key)), 5000);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      es.close();
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [router, meId]);

  return (
    <>
      <span className="sr-only" data-live={connected ? "on" : "off"} />
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-80 flex-col gap-2">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.button
              key={t.key}
              layout
              initial={{ opacity: 0, x: 60, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              onClick={() => {
                if (t.projectId) router.push(t.taskId ? `/projects/${t.projectId}/${t.taskId}` : `/projects/${t.projectId}`);
                setToasts((list) => list.filter((x) => x.key !== t.key));
              }}
              className="pointer-events-auto flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-zinc-900/90 p-3 text-left shadow-2xl shadow-black/40 backdrop-blur-xl"
            >
              <Avatar name={t.actorName} userId={t.actorId || null} size={30} />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium text-zinc-100">{t.actorName}</span> <span className="text-zinc-400">{t.text}</span>
              </span>
              <Radio size={13} className="mt-1 shrink-0 animate-pulse text-violet-300" />
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
