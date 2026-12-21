"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import { addRequester, deleteRequester, listRequesters, setUnsubscribed, updateRequester, type RequesterLite } from "@/lib/requesters";

type Result = { requester?: RequesterLite; error?: string; ok?: boolean };

export async function listRequestersAction(): Promise<RequesterLite[]> {
  await requireUser();
  return listRequesters();
}

export async function addRequesterAction(name: string, email: string): Promise<Result> {
  const me = await requireUser();
  const r = addRequester({ name, email }, me.id);
  revalidatePath("/settings/people");
  return r;
}

export async function updateRequesterAction(id: string, input: { name: string; email: string; emailsOn: boolean }): Promise<Result> {
  await requireUser();
  const r = updateRequester(id, input);
  if (!r.error) revalidatePath("/", "layout");
  return r;
}

/** Admins only. Their tasks stay; they just lose the "Requested by". */
export async function deleteRequesterAction(id: string): Promise<Result> {
  await requireAdmin();
  deleteRequester(id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Public: the unsubscribe link in requester emails. The token is the only credential. */
export async function setUnsubscribedAction(token: string, off: boolean): Promise<Result> {
  return setUnsubscribed(token, off) ? { ok: true } : { error: "This link isn't valid any more." };
}
