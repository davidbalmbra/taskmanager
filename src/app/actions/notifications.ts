"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { writePref } from "@/lib/prefs";
import { markTaskRead, removeNotifications, setRead } from "@/lib/notifications";
import { notificationPrefsSchema } from "@/lib/notifications-shared";

const idsSchema = z.array(z.number().int().positive()).min(1).max(500);

export async function markNotificationsReadAction(ids: number[] | "all", read = true) {
  const me = await requireUser();
  setRead(me, ids === "all" ? "all" : idsSchema.parse(ids), read === true);
}

export async function markTaskNotificationsReadAction(taskId: string) {
  const me = await requireUser();
  markTaskRead(me, z.uuid().parse(taskId));
}

export async function removeNotificationsAction(ids: number[] | "read") {
  const me = await requireUser();
  removeNotifications(me, ids === "read" ? "read" : idsSchema.parse(ids));
}

export async function setNotificationPrefsAction(prefs: unknown) {
  const me = await requireUser();
  writePref(me.id, "notifications", notificationPrefsSchema.parse(prefs));
}
