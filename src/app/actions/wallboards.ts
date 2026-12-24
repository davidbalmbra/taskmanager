"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { createBoard, deleteBoard, getBoard, previewPayload, updateBoard } from "@/lib/wallboards";
import { sanitizeConfig, TEMPLATES, templateConfig, type TemplateId, type WallConfig, type WallPayload } from "@/lib/wallboards-shared";

/** Wallboards put project data on a public link, so only workspace admins can make or change them. */
async function board(id: string) {
  const me = await requireAdmin();
  const b = isUuid(id) ? getBoard(id) : null;
  if (!b) throw new Error("That wallboard no longer exists.");
  return { me, b };
}

const cleanName = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const refresh = () => revalidatePath("/wallboards", "layout");

export async function createWallboardAction(name: string, template: string): Promise<{ id?: string; error?: string }> {
  const me = await requireAdmin();
  const n = cleanName(name);
  if (!n) return { error: "Give the wallboard a name." };
  const t = TEMPLATES.find((x) => x.id === template)?.id ?? ("overview" as TemplateId);
  const id = createBoard(n, templateConfig(t), me.id);
  refresh();
  return { id };
}

export async function saveWallboardAction(id: string, name: string, config: WallConfig): Promise<{ error?: string }> {
  const { b } = await board(id);
  const n = cleanName(name);
  if (!n) return { error: "Give the wallboard a name." };
  updateBoard(b.id, { name: n, config: sanitizeConfig(config) });
  refresh();
  return {};
}

export async function setWallboardEnabledAction(id: string, enabled: boolean) {
  const { b } = await board(id);
  updateBoard(b.id, { enabled: enabled === true });
  refresh();
}

/** Makes a fresh link; the old one stops working straight away. */
export async function newWallboardLinkAction(id: string): Promise<{ token: string }> {
  const { b } = await board(id);
  updateBoard(b.id, { newLink: true });
  refresh();
  return { token: getBoard(b.id)!.token };
}

export async function duplicateWallboardAction(id: string): Promise<{ id: string }> {
  const { me, b } = await board(id);
  const copy = createBoard(`${b.name} (copy)`.slice(0, 80), b.config, me.id);
  refresh();
  return { id: copy };
}

export async function deleteWallboardAction(id: string) {
  const { b } = await board(id);
  deleteBoard(b.id);
  refresh();
}

/** Live data for a board that's still being edited. */
export async function previewWallboardAction(name: string, config: WallConfig): Promise<WallPayload> {
  await requireAdmin();
  return previewPayload(cleanName(name), sanitizeConfig(config));
}
