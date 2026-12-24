import { getCurrentUser } from "@/lib/auth";
import { currentJob } from "@/lib/backups";

export const dynamic = "force-dynamic";

/** Progress of the running backup or restore, for Settings > Backups. */
export async function GET() {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return new Response("Not found", { status: 404 });
  return Response.json(currentJob(), { headers: { "Cache-Control": "no-store" } });
}
