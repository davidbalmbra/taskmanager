import "server-only";
import { EventEmitter } from "node:events";

/**
 * Live updates. The app runs as one Node process, so an in-memory emitter is
 * enough: server actions publish, and each open /api/events stream listens.
 */
export type LiveEvent = {
  /** "project": something in one project changed. "workspace": shared things (statuses, projects list) changed. "user": only for userId's own tabs (the notification bell). */
  scope: "project" | "workspace" | "user";
  userId?: number;
  /** "user" events: their unread notifications, and whether one just arrived. */
  unread?: number;
  fresh?: boolean;
  projectId?: string;
  taskId?: string;
  actorId: number;
  actorName: string;
  /** Short human summary for a toast, e.g. "moved Fix footer to Done". */
  text?: string;
};

const g = globalThis as unknown as { __tmBus?: EventEmitter };
export const bus = g.__tmBus ?? (g.__tmBus = new EventEmitter().setMaxListeners(0));

export function publish(e: LiveEvent) {
  bus.emit("event", e);
}
