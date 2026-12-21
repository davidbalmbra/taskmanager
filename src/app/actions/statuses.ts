"use server";

import { revalidatePath } from "next/cache";
import { eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { publish } from "@/lib/realtime";
import { COLOR_NAMES } from "@/lib/colors";
import { listStatuses } from "@/lib/tasks";

type Result = { ok?: boolean; error?: string };

const statusSchema = z.object({
  name: z.string().trim().min(1, "Give the status a name").max(40),
  color: z.enum(COLOR_NAMES as [string, ...string[]]),
  isDone: z.boolean(),
});

/** Statuses show everywhere, so everyone's pages refresh. */
const refresh = () => {
  revalidatePath("/", "layout");
  void requireAdmin().then((me) => publish({ scope: "workspace", actorId: me.id, actorName: me.name }));
};

export async function createStatusAction(input: z.input<typeof statusSchema>): Promise<Result> {
  await requireAdmin();
  const p = statusSchema.safeParse(input);
  if (!p.success) return { error: p.error.issues[0].message };
  const position = listStatuses().length;
  getDb().insert(schema.statuses).values({ ...p.data, position }).run();
  refresh();
  return { ok: true };
}

export async function updateStatusAction(id: number, input: z.input<typeof statusSchema>): Promise<Result> {
  await requireAdmin();
  const p = statusSchema.safeParse(input);
  if (!p.success) return { error: p.error.issues[0].message };
  const current = listStatuses().find((s) => s.id === id);
  if (!current) return { error: "Status not found." };
  if (current.isDefault && p.data.isDone) return { error: "The default status for new tasks can't count as done." };
  const db = getDb();
  db.update(schema.statuses).set(p.data).where(eq(schema.statuses.id, id)).run();
  // Keep completedAt in step with whether the status counts as done.
  if (p.data.isDone !== current.isDone) {
    db.update(schema.tasks).set({ completedAt: p.data.isDone ? new Date() : null }).where(eq(schema.tasks.statusId, id)).run();
  }
  refresh();
  return { ok: true };
}

/** The bell: email a task's requester when it moves into this status. */
export async function setStatusNotifyAction(id: number, on: boolean): Promise<Result> {
  await requireAdmin();
  getDb().update(schema.statuses).set({ notifyRequester: on }).where(eq(schema.statuses.id, id)).run();
  revalidatePath("/settings", "layout");
  return { ok: true };
}

export async function setDefaultStatusAction(id: number): Promise<Result> {
  await requireAdmin();
  const s = listStatuses().find((x) => x.id === id);
  if (!s) return { error: "Status not found." };
  if (s.isDone) return { error: "A status that counts as done can't be the default for new tasks." };
  const db = getDb();
  db.update(schema.statuses).set({ isDefault: false }).where(ne(schema.statuses.id, id)).run();
  db.update(schema.statuses).set({ isDefault: true }).where(eq(schema.statuses.id, id)).run();
  refresh();
  return { ok: true };
}

export async function reorderStatusesAction(ids: number[]): Promise<Result> {
  await requireAdmin();
  const db = getDb();
  db.transaction((tx) => {
    ids.forEach((id, position) => tx.update(schema.statuses).set({ position }).where(eq(schema.statuses.id, id)).run());
  });
  refresh();
  return { ok: true };
}

/** Deletes a status, moving its tasks to another one first. */
export async function deleteStatusAction(id: number, moveTo: number): Promise<Result> {
  await requireAdmin();
  const all = listStatuses();
  const s = all.find((x) => x.id === id);
  const target = all.find((x) => x.id === moveTo);
  if (!s) return { ok: true };
  if (all.length <= 1) return { error: "You need at least one status." };
  if (!target || target.id === id) return { error: "Choose where to move this status's tasks." };
  const db = getDb();
  db.transaction((tx) => {
    tx.update(schema.tasks)
      .set({ statusId: target.id, completedAt: target.isDone ? new Date() : null })
      .where(eq(schema.tasks.statusId, id))
      .run();
    tx.delete(schema.statuses).where(eq(schema.statuses.id, id)).run();
    if (s.isDefault) tx.update(schema.statuses).set({ isDefault: true }).where(eq(schema.statuses.id, all.find((x) => x.id !== id && !x.isDone)?.id ?? target.id)).run();
  });
  refresh();
  return { ok: true };
}
