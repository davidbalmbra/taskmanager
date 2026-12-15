"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  burnPasswordCheck, clearFailedLogins, createSession, destroySession,
  hashPassword, isRateLimited, recordFailedLogin, verifyPassword,
} from "@/lib/auth";
import { isSetupComplete, setSetting } from "@/lib/settings";
import { acceptInvite, acceptReset } from "@/lib/invites";

export type FormState = { error?: string; ok?: boolean; message?: string } | undefined;

const setupSchema = z.object({
  appName: z.string().trim().min(1, "Give your workspace a name").max(60),
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export async function setupAction(_: FormState, form: FormData): Promise<FormState> {
  if (isSetupComplete()) return { error: "Setup has already been completed." };
  const parsed = setupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { appName, name, email, password } = parsed.data;

  const db = getDb();
  const passwordHash = await hashPassword(password);
  const userId = db.transaction((tx) => {
    // Guard against two browsers finishing setup at the same moment.
    const existing = tx.select({ id: schema.users.id }).from(schema.users).limit(1).get();
    if (existing) return null;
    const u = tx.insert(schema.users)
      .values({ email, name, passwordHash, role: "admin" })
      .returning({ id: schema.users.id })
      .get();
    return u.id;
  });
  if (!userId) return { error: "Setup has already been completed." };

  setSetting("app.name", appName);
  setSetting("app.secret", crypto.randomBytes(32).toString("hex"));
  setSetting("app.setupCompletedAt", new Date().toISOString());

  await createSession(userId);
  redirect("/dashboard?welcome=1");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
  next: z.string().optional(),
});

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const { email, password, next } = loginSchema.parse(Object.fromEntries(form));
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}|${email}`;
  if (isRateLimited(key)) return { error: "Too many attempts. Try again in 15 minutes." };

  const user = getDb().select().from(schema.users).where(eq(schema.users.email, email)).get();
  const valid = user ? await verifyPassword(password, user.passwordHash) : (await burnPasswordCheck(password), false);
  if (!user || !valid || !user.active) {
    recordFailedLogin(key);
    return { error: user && valid && !user.active ? "This account has been disabled." : "Email or password is incorrect." };
  }
  clearFailedLogins(key);
  getDb().update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id)).run();
  await createSession(user.id);
  // Only same-site paths, so a crafted link can't send people elsewhere.
  redirect(next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

const passwordFields = {
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  confirm: z.string(),
};
const inviteSchema = z
  .object({ token: z.string(), name: z.string().trim().min(1, "Enter your name").max(80), ...passwordFields })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });
const resetSchema = z
  .object({ token: z.string(), ...passwordFields })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

/** Someone accepting an invite: they choose their own name and password. */
export async function acceptInviteAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = await acceptInvite(parsed.data.token, parsed.data.name, parsed.data.password);
  if ("error" in r) return { error: r.error };
  await destroySession();
  getDb().update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, r.userId)).run();
  await createSession(r.userId);
  redirect("/dashboard?welcome=1");
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = await acceptReset(parsed.data.token, parsed.data.password);
  if ("error" in r) return { error: r.error };
  await destroySession();
  await createSession(r.userId);
  redirect("/dashboard");
}
