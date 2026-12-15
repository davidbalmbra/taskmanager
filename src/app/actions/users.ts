"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { notifyWelcome } from "@/lib/email/notify";
import { emailReady } from "@/lib/email/send";
import type { FormState } from "./auth";

const createSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  role: z.enum(["admin", "user"]),
});

export async function createUserAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb();
  const exists = db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, parsed.data.email)).get();
  if (exists) return { error: "A user with that email already exists." };
  db.insert(schema.users)
    .values({ ...parsed.data, passwordHash: await hashPassword(parsed.data.password) })
    .run();
  revalidatePath("/admin/users");
  const welcome = form.get("sendWelcome") === "on";
  if (welcome) after(() => notifyWelcome(me, parsed.data));
  return { ok: true, message: `${parsed.data.name} can now sign in.${welcome && emailReady() ? " A welcome email is on its way." : ""}` };
}

function otherActiveAdmins(userId: number) {
  return getDb()
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, "admin"), eq(schema.users.active, true), ne(schema.users.id, userId)))
    .all().length;
}

const updateSchema = z.object({
  id: z.coerce.number().int(),
  name: z.string().trim().min(1, "Enter a name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(["admin", "user"]),
  active: z.enum(["on"]).optional(),
  password: z.string().max(200).optional(),
});

export async function updateUserAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, name, email, role, password } = parsed.data;
  const active = parsed.data.active === "on";
  const db = getDb();

  if ((role !== "admin" || !active) && otherActiveAdmins(id) === 0) {
    return { error: "There must always be at least one active admin." };
  }
  if (id === me.id && !active) return { error: "You can't disable your own account." };
  const clash = db.select({ id: schema.users.id }).from(schema.users)
    .where(and(eq(schema.users.email, email), ne(schema.users.id, id))).get();
  if (clash) return { error: "Another user already has that email." };
  if (password && password.length > 0 && password.length < 8) {
    return { error: "New password must be at least 8 characters." };
  }

  db.update(schema.users)
    .set({
      name, email, role, active,
      ...(password ? { passwordHash: await hashPassword(password) } : {}),
    })
    .where(eq(schema.users.id, id))
    .run();
  // Signing out a disabled user, or one whose password changed, everywhere.
  if (!active || password) db.delete(schema.sessions).where(eq(schema.sessions.userId, id)).run();
  revalidatePath("/admin/users");
  return { ok: true, message: "Saved." };
}
