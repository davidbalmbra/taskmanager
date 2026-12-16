"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { hashPassword, requireAdmin, requireUser, verifyPassword } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/settings";
import { findTheme } from "@/lib/themes";
import { BUILT_IN_THEMES } from "@/lib/themes/builtin";
import { themeSchema } from "@/lib/themes/types";
import type { FormState } from "./auth";
import { removeAvatar, saveAvatar } from "@/lib/avatars";

const refresh = () => revalidatePath("/", "layout");

export async function updateWorkspaceAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = z.object({ appName: z.string().trim().min(1, "Enter an application name").max(60) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  setSetting("app.name", parsed.data.appName);
  refresh();
  return { ok: true, message: "Application name saved." };
}

/** Personal theme. null means "follow the workspace default". */
export async function setMyThemeAction(themeId: string | null) {
  const me = await requireUser();
  if (!getSetting("appearance.allowUserThemes")) throw new Error("Personal themes are turned off.");
  if (themeId && !findTheme(themeId)) throw new Error("Unknown theme.");
  getDb().update(schema.users).set({ theme: themeId }).where(eq(schema.users.id, me.id)).run();
  refresh();
}

export async function setDefaultThemeAction(themeId: string) {
  await requireAdmin();
  if (!findTheme(themeId)) throw new Error("Unknown theme.");
  setSetting("appearance.defaultTheme", themeId);
  refresh();
}

export async function setAllowUserThemesAction(allow: boolean) {
  await requireAdmin();
  setSetting("appearance.allowUserThemes", allow);
  refresh();
}

export async function installThemeAction(json: string): Promise<FormState> {
  await requireAdmin();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: "That isn't valid JSON." };
  }
  const parsed = themeSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `Theme is invalid at "${issue.path.join(".") || "root"}": ${issue.message}` };
  }
  const theme = parsed.data;
  if (BUILT_IN_THEMES.some((t) => t.id === theme.id)) {
    return { error: `"${theme.id}" is a built-in theme id. Give your theme a different id.` };
  }
  const installed = getSetting("themes.installed").filter((t) => (t as { id?: string })?.id !== theme.id);
  const updating = installed.length !== getSetting("themes.installed").length;
  setSetting("themes.installed", [...installed, theme]);
  refresh();
  return { ok: true, message: `${updating ? "Updated" : "Installed"} “${theme.name}”.` };
}

export async function removeThemeAction(themeId: string) {
  await requireAdmin();
  setSetting("themes.installed", getSetting("themes.installed").filter((t) => (t as { id?: string })?.id !== themeId));
  if (getSetting("appearance.defaultTheme") === themeId) setSetting("appearance.defaultTheme", BUILT_IN_THEMES[0].id);
  getDb().update(schema.users).set({ theme: null }).where(eq(schema.users.theme, themeId)).run();
  refresh();
}

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const parsed = z
    .object({ name: z.string().trim().min(1, "Enter your name").max(80), email: z.email("Enter a valid email").trim().toLowerCase() })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const clash = db.select({ id: schema.users.id }).from(schema.users)
    .where(and(eq(schema.users.email, parsed.data.email), ne(schema.users.id, me.id))).get();
  if (clash) return { error: "Another user already has that email." };
  db.update(schema.users).set(parsed.data).where(eq(schema.users.id, me.id)).run();
  refresh();
  return { ok: true, message: "Profile saved." };
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const parsed = z
    .object({
      current: z.string().min(1, "Enter your current password"),
      password: z.string().min(8, "New password must be at least 8 characters").max(200),
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { message: "New passwords don't match" })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const row = db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, me.id)).get();
  if (!row || !(await verifyPassword(parsed.data.current, row.hash))) return { error: "Current password is incorrect." };
  db.update(schema.users).set({ passwordHash: await hashPassword(parsed.data.password) }).where(eq(schema.users.id, me.id)).run();
  return { ok: true, message: "Password changed." };
}

/** Upload a profile photo (already cropped and shrunk in the browser). */
export async function uploadAvatarAction(form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const me = await requireUser();
  const file = form.get("photo");
  if (!(file instanceof File)) return { error: "Choose a picture first." };
  const r = await saveAvatar(me.id, file);
  if (r.error) return r;
  refresh();
  return { ok: true };
}

export async function removeAvatarAction(): Promise<{ ok?: boolean }> {
  const me = await requireUser();
  removeAvatar(me.id);
  refresh();
  return { ok: true };
}
