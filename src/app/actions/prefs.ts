"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { writePref } from "@/lib/prefs";
import { boardFilterSchema, reportFilterSchema, taskViewSchema } from "@/lib/prefs-shared";

const scopeSchema = z.union([z.uuid(), z.literal("personal")]);

export async function saveBoardFiltersAction(scope: string, filters: unknown) {
  const user = await requireUser();
  const s = scopeSchema.safeParse(scope);
  const f = boardFilterSchema.safeParse(filters);
  if (!s.success || !f.success) return { error: "Invalid filters" };
  writePref(user.id, `board:${s.data}`, f.data);
  return { ok: true };
}

export async function saveTaskViewAction(scope: string, view: unknown) {
  const user = await requireUser();
  const s = scopeSchema.safeParse(scope);
  const v = taskViewSchema.safeParse(view);
  if (!s.success || !v.success) return { error: "Invalid view" };
  writePref(user.id, `view:${s.data}`, v.data);
  return { ok: true };
}

export async function saveReportFiltersAction(filters: unknown) {
  const user = await requireUser();
  const f = reportFilterSchema.safeParse(filters);
  if (!f.success) return { error: "Invalid filters" };
  writePref(user.id, "reports", f.data);
  return { ok: true };
}
