import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq, isNotNull } from "drizzle-orm";
import { getDb, schema } from "./db";
import { AVATARS_DIR } from "./paths";

/**
 * Profile photos. The browser crops and shrinks the picture to a small square
 * before upload, so files here are tiny. Each upload gets a new random name,
 * which doubles as the cache-busting version in the URL.
 */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/webp": { ext: ".webp", magic: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  "image/png": { ext: ".png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/jpeg": { ext: ".jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
};

export const avatarUrl = (userId: number, file: string) => `/api/avatars/${userId}?v=${path.parse(file).name.slice(-8)}`;

/** userId → photo URL, for everyone who has one. */
export function avatarMap(): Record<number, string> {
  return Object.fromEntries(
    getDb()
      .select({ id: schema.users.id, avatar: schema.users.avatar })
      .from(schema.users)
      .where(isNotNull(schema.users.avatar))
      .all()
      .map((u) => [u.id, avatarUrl(u.id, u.avatar!)]),
  );
}

export async function saveAvatar(userId: number, file: File): Promise<{ error?: string }> {
  if (file.size === 0) return { error: "That file is empty." };
  if (file.size > MAX_AVATAR_BYTES) return { error: "That picture is too large. Try one under 2 MB." };
  const kind = TYPES[file.type];
  const buf = Buffer.from(await file.arrayBuffer());
  if (!kind || !kind.magic(buf)) return { error: "Use a PNG, JPEG or WebP picture." };
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
  const name = `${userId}-${crypto.randomBytes(6).toString("hex")}${kind.ext}`;
  fs.writeFileSync(path.join(AVATARS_DIR, name), buf);
  const old = clearAvatarRow(userId);
  getDb().update(schema.users).set({ avatar: name }).where(eq(schema.users.id, userId)).run();
  if (old) removeFile(old);
  return {};
}

export function removeAvatar(userId: number) {
  const old = clearAvatarRow(userId);
  if (old) removeFile(old);
}

function clearAvatarRow(userId: number) {
  const row = getDb().select({ avatar: schema.users.avatar }).from(schema.users).where(eq(schema.users.id, userId)).get();
  getDb().update(schema.users).set({ avatar: null }).where(eq(schema.users.id, userId)).run();
  return row?.avatar ?? null;
}

function removeFile(name: string) {
  fs.rmSync(path.join(AVATARS_DIR, path.basename(name)), { force: true });
}

/** The stored photo for a user, or null. */
export function readAvatar(userId: number): { body: Buffer; type: string } | null {
  const row = getDb().select({ avatar: schema.users.avatar }).from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!row?.avatar) return null;
  const file = path.join(AVATARS_DIR, path.basename(row.avatar));
  if (!fs.existsSync(file)) return null;
  const ext = path.extname(file);
  const type = Object.entries(TYPES).find(([, k]) => k.ext === ext)?.[0] ?? "application/octet-stream";
  return { body: fs.readFileSync(file), type };
}
