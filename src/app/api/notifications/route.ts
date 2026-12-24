import { getCurrentUser } from "@/lib/auth";
import { listNotifications } from "@/lib/notifications";
import { notificationPrefs } from "@/lib/prefs";

export const dynamic = "force-dynamic";

/** One page of the signed-in person's notifications: ?before=<id>&unread=1. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const q = new URL(request.url).searchParams;
  const before = Number(q.get("before"));
  const page = listNotifications(user, { before: Number.isInteger(before) && before > 0 ? before : undefined, unreadOnly: q.get("unread") === "1" });
  return Response.json({ ...page, prefs: notificationPrefs(user.id) }, { headers: { "Cache-Control": "no-store" } });
}
