import { getCurrentUser } from "@/lib/auth";
import { exportRows } from "@/lib/reports";
import { isUuid } from "@/lib/ids";
import { csvResponse } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** CSV of every task the signed-in user can see, optionally for one project. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const p = new URL(request.url).searchParams.get("project");
  const rows = exportRows(user, p && isUuid(p) ? p : null);
  return csvResponse(rows, `tasks-${new Date().toISOString().slice(0, 10)}.csv`);
}
