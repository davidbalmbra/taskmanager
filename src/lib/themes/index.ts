import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "../db";
import { getSetting } from "../settings";
import type { SessionUser } from "../auth";
import { BUILT_IN_THEMES, DEFAULT_THEME_ID } from "./builtin";
import { themeSchema, type Theme, type ThemeWithSource } from "./types";

/** Built-in themes plus any installed from Settings (stored in the database). */
export function listThemes(): ThemeWithSource[] {
  const installed = getSetting("themes.installed")
    .map((t) => themeSchema.safeParse(t))
    .filter((r) => r.success)
    .map((r) => ({ ...r.data, builtIn: false }));
  const builtInIds = new Set(BUILT_IN_THEMES.map((t) => t.id));
  return [
    ...BUILT_IN_THEMES.map((t) => ({ ...t, builtIn: true })),
    ...installed.filter((t) => !builtInIds.has(t.id)),
  ];
}

export function findTheme(id: string | null | undefined): Theme | undefined {
  if (!id) return undefined;
  return listThemes().find((t) => t.id === id);
}

export function workspaceTheme(): Theme {
  return findTheme(getSetting("appearance.defaultTheme")) ?? BUILT_IN_THEMES.find((t) => t.id === DEFAULT_THEME_ID)!;
}

/** The theme a person sees: their own choice if allowed, otherwise the workspace default. */
export function themeForUser(user: SessionUser | null): Theme {
  if (user && getSetting("appearance.allowUserThemes")) {
    const row = getDb().select({ theme: schema.users.theme }).from(schema.users).where(eq(schema.users.id, user.id)).get();
    const own = findTheme(row?.theme);
    if (own) return own;
  }
  return workspaceTheme();
}
