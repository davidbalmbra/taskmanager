import { readAvatar } from "@/lib/avatars";
import { boardByToken, showsPhotoOf } from "@/lib/wallboards";

/** A profile photo on a public wallboard: only for people that board is showing right now. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const board = boardByToken(token);
  const userId = Number(id);
  const photo = board && Number.isInteger(userId) && showsPhotoOf(board, userId) ? readAvatar(userId) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.body), {
    headers: { "Content-Type": photo.type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
