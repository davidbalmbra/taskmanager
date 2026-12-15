"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createApiToken, revokeApiToken } from "@/lib/api-tokens";

const schema = z.object({
  name: z.string().trim().min(1, "Give the token a name, like “Claude Code on my laptop”").max(80),
  scope: z.enum(["read", "write"]),
  expiresDays: z.union([z.literal(30), z.literal(90), z.literal(365), z.null()]),
});

/** Makes a personal API token. The full token is returned once and never shown again. */
export async function createTokenAction(input: z.input<typeof schema>): Promise<{ token?: string; error?: string }> {
  const me = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { token } = createApiToken(me.id, parsed.data);
  revalidatePath("/settings/claude");
  return { token };
}

/** Revokes a personal token or disconnects an app. Only your own. */
export async function revokeTokenAction(id: number): Promise<{ ok?: boolean; error?: string }> {
  const me = await requireUser();
  if (!revokeApiToken(me.id, id)) return { error: "That token is already gone." };
  revalidatePath("/settings/claude");
  return { ok: true };
}
