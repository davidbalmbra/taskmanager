import { getCurrentUser } from "@/lib/auth";
import { readAvatar } from "@/lib/avatars";

/** A user's profile photo. Any signed-in person may see it. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return new Response("Not signed in", { status: 401 });
  const id = Number((await ctx.params).id);
  const a = Number.isInteger(id) ? readAvatar(id) : null;
  if (!a) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(a.body), {
    headers: {
      "Content-Type": a.type,
      // The URL carries a version that changes on each upload.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
