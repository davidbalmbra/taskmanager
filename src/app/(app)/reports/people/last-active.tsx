"use client";

import { useSyncExternalStore } from "react";

const everyMinute = (tick: () => void) => {
  const t = setInterval(tick, 60_000);
  return () => clearInterval(t);
};

/** "Active 5 minutes ago". Only worked out in the browser, whose clock the server can't match. */
export function LastActive({ at, className }: { at: string | null; className?: string }) {
  const minute = useSyncExternalStore(everyMinute, () => Math.floor(Date.now() / 60_000), () => null);
  if (!at) return <p className={className}>No recent activity</p>;
  if (minute === null) return <p className={className}>&nbsp;</p>;
  const m = Math.max(0, minute - Math.floor(new Date(at).getTime() / 60_000));
  const [n, unit] = m < 60 ? [m, "minute"] : m < 1440 ? [Math.floor(m / 60), "hour"] : [Math.floor(m / 1440), "day"];
  return <p className={className}>{m < 1 ? "Active just now" : `Active ${n} ${unit}${n === 1 ? "" : "s"} ago`}</p>;
}
