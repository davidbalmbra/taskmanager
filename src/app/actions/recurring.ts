"use server";

import { requireUser } from "@/lib/auth";
import { createRecurrence, deleteRecurrence, listRecurrences, setRecurrencePaused, updateRecurrence, type RecurrenceInput } from "@/lib/recurring";
import { createTemplate, deleteTemplate, listTemplates, updateTemplate, type TemplateInput } from "@/lib/templates";
import { refresh } from "@/lib/task-ops";
import type { RepeatInfo, TemplateInfo } from "@/lib/recurring-shared";

type Result = { ok?: boolean; error?: string; id?: string; taskId?: string };

function done(r: { ok?: true; error?: string; projectId?: string; id?: string; taskId?: string }, projectId?: string): Result {
  if (r.error) return { error: r.error };
  const p = projectId ?? r.projectId;
  if (p) refresh(p);
  return { ok: true, id: r.id, taskId: r.taskId };
}

export async function listRepeatsAction(projectId: string): Promise<{ repeats: RepeatInfo[]; templates: TemplateInfo[] }> {
  const me = await requireUser();
  return { repeats: listRecurrences(me, projectId), templates: listTemplates(me, projectId) };
}

export async function createRecurrenceAction(projectId: string, input: RecurrenceInput): Promise<Result> {
  const me = await requireUser();
  const r = createRecurrence(me, projectId, input);
  return done(r, r.error ? undefined : projectId);
}

export async function updateRecurrenceAction(id: string, input: RecurrenceInput): Promise<Result> {
  const me = await requireUser();
  return done(updateRecurrence(me, id, input));
}

export async function setRecurrencePausedAction(id: string, paused: boolean): Promise<Result> {
  const me = await requireUser();
  return done(setRecurrencePaused(me, id, paused));
}

export async function deleteRecurrenceAction(id: string): Promise<Result> {
  const me = await requireUser();
  return done(deleteRecurrence(me, id));
}

export async function createTemplateAction(projectId: string, input: TemplateInput): Promise<Result> {
  const me = await requireUser();
  const r = createTemplate(me, projectId, input);
  return r.error ? { error: r.error } : { ok: true, id: r.id };
}

export async function updateTemplateAction(id: string, input: TemplateInput): Promise<Result> {
  const me = await requireUser();
  const r = updateTemplate(me, id, input);
  return r.error ? { error: r.error } : { ok: true };
}

export async function deleteTemplateAction(id: string): Promise<Result> {
  const me = await requireUser();
  const r = deleteTemplate(me, id);
  return r.error ? { error: r.error } : { ok: true };
}
