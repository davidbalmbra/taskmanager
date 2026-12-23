import { getCurrentUser } from "@/lib/auth";
import { buildUserReport, userReportRows } from "@/lib/user-reports";
import { RANGES } from "@/lib/reports-shared";
import { isUuid } from "@/lib/ids";
import { csvResponse } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** One person's day-by-day numbers as CSV, for the same range and project as the page. */
export async function GET(request: Request, ctx: RouteContext<"/api/reports/people/[id]/export">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const q = new URL(request.url).searchParams;
  const days = Number(q.get("days"));
  const project = q.get("project");
  const report = /^\d+$/.test(id)
    ? buildUserReport(user, Number(id), (RANGES as readonly number[]).includes(days) ? days : 30, project && isUuid(project) ? project : null)
    : null;
  if (!report) return new Response("Not found", { status: 404 });
  const slug = report.person.name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "person";
  return csvResponse(userReportRows(report), `activity-${slug}-${report.to}.csv`);
}
