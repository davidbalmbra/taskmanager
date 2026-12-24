"use client";

import { AnimatePresence, motion } from "motion/react";
import { Maximize, Unplug, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Celebration, CELEBRATE_MS } from "@/components/wall/celebration";
import { WallScreen } from "@/components/wall/screen";
import type { WallPayload } from "@/lib/wallboards-shared";

/** The public board: keeps itself up to date, turns its pages and celebrates finished tasks. */
export function WallLive({ token, initial }: { token: string; initial: WallPayload }) {
  const [payload, setPayload] = useState(initial);
  const [closed, setClosed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [turn, setTurn] = useState(0);
  const [party, setParty] = useState<WallPayload["latestDone"]>(null);
  const [awake, setAwake] = useState(false);
  const seen = useRef(initial.latestDone?.key ?? "");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/wall/${token}`, { cache: "no-store" });
      if (res.status === 404) return setClosed(true);
      if (!res.ok) return setOffline(true);
      const next: WallPayload = await res.json();
      // The app was restarted, perhaps with an update: start fresh so this screen runs the same version.
      if (next.boot !== initial.boot) return location.reload();
      setClosed(false);
      setOffline(false);
      setPayload(next);
      const done = next.latestDone;
      if (done && done.key !== seen.current) {
        // Only news counts. Re-opening the last finished task makes an older one "latest" again.
        const at = (k: string) => Number(k.split(":")[1] ?? 0);
        if (next.config.celebrate && at(done.key) > at(seen.current)) setParty(done);
        seen.current = done.key;
      }
    } catch {
      setOffline(true);
    }
  }, [token, initial.boot]);

  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined;
    let es: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(wait);
      wait = setTimeout(load, 250);
    };
    const connect = () => {
      es = new EventSource(`/api/wall/${token}/events`);
      es.onmessage = soon;
      es.onerror = () => {
        soon();
        // The browser gives up for good after an error status, so try again ourselves.
        if (es?.readyState === EventSource.CLOSED) retry = setTimeout(connect, 15_000);
      };
    };
    connect();
    // Dates roll over and connections drop quietly, so check now and then as well.
    const poll = setInterval(load, 60_000);
    return () => {
      es?.close();
      clearTimeout(wait);
      clearTimeout(retry);
      clearInterval(poll);
    };
  }, [token, load]);

  const { pages, rotateSeconds } = payload.config;
  useEffect(() => {
    if (pages.length < 2) return;
    const t = setTimeout(() => setTurn((n) => n + 1), rotateSeconds * 1000);
    return () => clearTimeout(t);
  }, [pages.length, rotateSeconds, turn]);

  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(null), CELEBRATE_MS);
    return () => clearTimeout(t);
  }, [party]);

  // Ask the screen not to sleep. Needs asking again each time the page comes back into view.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const ask = () => {
      if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);

  // The full-screen button and the pointer hide when nobody's moving the mouse.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const move = () => {
      setAwake(true);
      clearTimeout(t);
      t = setTimeout(() => setAwake(false), 2500);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", move);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
    };
  }, []);

  return (
    <main className={`fixed inset-0 ${awake ? "" : "cursor-none"}`}>
      {closed ? (
        <WallClosed />
      ) : (
        <WallScreen payload={payload} pageId={pages[turn % pages.length].id} stack progress>
          <AnimatePresence>{party && <Celebration key={party.key} done={party} />}</AnimatePresence>
        </WallScreen>
      )}
      <AnimatePresence>
        {offline && !closed && (
          <motion.p initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} className="absolute bottom-5 left-5 z-50 flex items-center gap-2 rounded-full bg-zinc-800 px-4 py-2 text-sm text-zinc-200">
            <WifiOff size={15} className="animate-pulse" /> Reconnecting…
          </motion.p>
        )}
        {awake && !closed && (
          <motion.button
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}
            className="absolute bottom-5 right-5 z-50 flex cursor-pointer items-center gap-2 rounded-full bg-zinc-800 px-5 py-2.5 text-sm font-medium text-zinc-100 shadow-xl"
          >
            <Maximize size={16} /> Full screen
          </motion.button>
        )}
      </AnimatePresence>
    </main>
  );
}

export function WallClosed() {
  return (
    <div className="flex h-full min-h-screen flex-col items-center justify-center gap-5 bg-zinc-950 p-8 text-center">
      <motion.span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/[0.06] text-zinc-300" animate={{ rotate: [0, -8, 8, 0], y: [0, -8, 0] }} transition={{ duration: 3, repeat: Infinity }}>
        <Unplug size={36} />
      </motion.span>
      <p className="text-2xl font-semibold text-zinc-100">This wallboard isn&apos;t available</p>
      <p className="max-w-md text-zinc-400">It may have been switched off or given a new link. Ask whoever runs it for the current one.</p>
    </div>
  );
}
