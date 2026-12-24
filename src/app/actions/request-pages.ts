"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { deleteUpload, saveUpload } from "@/lib/storage";
import { getSetting, setSetting } from "@/lib/settings";
import { findTheme } from "@/lib/themes";
import { createRequest, personForPage, requestSchema, resetPageLink, setPageEmails, tooManyRequests } from "@/lib/request-pages";
import { MAX_REQUEST_FILES, MAX_REQUEST_FILE_BYTES, type RequestsConfig } from "@/lib/request-pages-shared";

type Result = { ok?: boolean; error?: string; id?: string };

const GONE = "This link isn't valid any more. Ask the team for a new one.";

/** Public: a new request from someone's own page. The token is the only credential. */
export async function submitRequestAction(token: string, form: FormData): Promise<Result> {
  const person = personForPage(String(token));
  if (!person) return { error: GONE };
  if (tooManyRequests(person)) return { error: "That's a lot of requests in one go! Please try again in an hour." };
  const parsed = requestSchema.safeParse({
    title: String(form.get("title") ?? ""),
    details: String(form.get("details") ?? ""),
    priority: form.get("priority"),
    dueDate: form.get("dueDate") || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_REQUEST_FILES) return { error: `You can add up to ${MAX_REQUEST_FILES} files.` };
  if (files.some((f) => f.size > MAX_REQUEST_FILE_BYTES)) return { error: "Each file needs to be under 10 MB." };

  const uploads: Awaited<ReturnType<typeof saveUpload>>[] = [];
  try {
    for (const f of files) uploads.push(await saveUpload(f));
    const id = createRequest(person, parsed.data, uploads);
    revalidatePath(`/r/${token}`);
    return { ok: true, id };
  } catch (e) {
    await Promise.all(uploads.map((u) => deleteUpload(u.storedName)));
    console.error("[requests] couldn't save a request", e);
    return { error: "Something went wrong and your request wasn't sent. Please try again." };
  }
}

/** Public: the email switch on someone's own page. */
export async function setPageEmailsAction(token: string, on: boolean): Promise<Result> {
  const person = personForPage(String(token));
  if (!person) return { error: GONE };
  setPageEmails(person, Boolean(on));
  revalidatePath(`/r/${token}`);
  return { ok: true };
}

const pageSchema = z.object({
  enabled: z.boolean(),
  message: z.string().trim().max(1000, "Keep the message under 1,000 characters"),
  theme: z.string().nullable(),
  projectId: z.string().nullable(),
});

const usableProject = (id: string) => {
  const p = getDb().select({ archived: schema.projects.archived, owner: schema.projects.personalOwnerId }).from(schema.projects).where(eq(schema.projects.id, id)).get();
  return !!p && !p.archived && p.owner === null;
};

export async function updatePersonPageAction(id: string, input: z.input<typeof pageSchema>): Promise<Result> {
  await requireAdmin();
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.theme && !findTheme(d.theme)) return { error: "That theme is no longer installed." };
  if (d.projectId && !usableProject(d.projectId)) return { error: "That project is archived or gone. Pick another." };
  getDb().update(schema.requesters)
    .set({ pageEnabled: d.enabled, pageMessage: d.message, pageTheme: d.theme, pageProjectId: d.projectId })
    .where(eq(schema.requesters.id, id)).run();
  revalidatePath("/settings/people");
  return { ok: true };
}

export async function resetPageLinkAction(id: string): Promise<Result> {
  await requireAdmin();
  resetPageLink(id);
  revalidatePath("/settings/people");
  return { ok: true };
}

export async function updateRequestsConfigAction(patch: Partial<RequestsConfig>): Promise<Result> {
  await requireAdmin();
  const next = { ...getSetting("requests.config") };
  if (patch.projectId !== undefined) {
    if (patch.projectId && !usableProject(patch.projectId)) return { error: "That project is archived or gone. Pick another." };
    next.projectId = patch.projectId;
  }
  if (patch.assigneeId !== undefined) next.assigneeId = patch.assigneeId === null ? null : Number(patch.assigneeId);
  if (patch.linkInEmails !== undefined) next.linkInEmails = Boolean(patch.linkInEmails);
  setSetting("requests.config", next);
  revalidatePath("/settings/people");
  return { ok: true };
}
