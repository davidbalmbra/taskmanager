import "server-only";
import { getSetting } from "@/lib/settings";

/**
 * Spaces out every email the app sends so the provider's rate limit is never hit
 * (Settings > Email > Maximum emails per second). Emails over the limit wait their turn.
 *
 * The app runs as one Node process, so an in-memory queue is enough. It lives on globalThis
 * because Next.js can load this module more than once (the digest scheduler and server actions).
 */
type Queue = { urgent: (() => void)[]; normal: (() => void)[]; lastStart: number; timer: ReturnType<typeof setTimeout> | null };

const g = globalThis as unknown as { __tmEmailQueue?: Queue };
const queue = g.__tmEmailQueue ?? (g.__tmEmailQueue = { urgent: [], normal: [], lastStart: -Infinity, timer: null });

function pump() {
  if (queue.timer || !(queue.urgent.length || queue.normal.length)) return;
  // The setting is read for each email, so a change applies to ones already waiting.
  const gap = 1000 / getSetting("email.maxPerSecond");
  const wait = queue.lastStart + gap - performance.now();
  if (wait > 0) {
    queue.timer = setTimeout(() => {
      queue.timer = null;
      pump();
    }, Math.ceil(wait));
    return;
  }
  queue.lastStart = performance.now();
  (queue.urgent.shift() ?? queue.normal.shift())!();
  pump();
}

/** Resolves when the next email may go out. Urgent ones (someone is waiting on them) go ahead of the rest. */
export function emailSlot(urgent = false) {
  return new Promise<void>((resolve) => {
    (urgent ? queue.urgent : queue.normal).push(resolve);
    pump();
  });
}
