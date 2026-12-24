import { boardByToken, publicPayload } from "@/lib/wallboards";

export const dynamic = "force-dynamic";

/** A public wallboard's current layout and data. The long token in the address is the only key. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const board = boardByToken((await ctx.params).token);
  if (!board) return Response.json({ error: "This wallboard isn't available." }, { status: 404 });
  return new Response(publicPayload(board), { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
