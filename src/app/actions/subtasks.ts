"use server";

import { requireUser } from "@/lib/auth";
import type { OpResult } from "@/lib/task-ops";
import { addSubtasks, deleteSubtask, reorderSubtasks, updateSubtask } from "@/lib/subtask-ops";

export async function addSubtasksAction(taskId: string, titles: string[]): Promise<OpResult> {
  return addSubtasks(await requireUser(), taskId, titles);
}

export async function updateSubtaskAction(id: string, patch: { title?: string; done?: boolean }): Promise<OpResult> {
  return updateSubtask(await requireUser(), id, patch);
}

export async function deleteSubtaskAction(id: string): Promise<OpResult> {
  return deleteSubtask(await requireUser(), id);
}

export async function reorderSubtasksAction(taskId: string, ids: string[]): Promise<OpResult> {
  return reorderSubtasks(await requireUser(), taskId, ids);
}
