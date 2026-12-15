import { getCurrentUser } from "@/lib/auth";
import { exportRows } from "@/lib/reports";
import { isUuid } from "@/lib/ids";

export const dynamic = "force-dynamic";

const cell = (v: string) => {
  // Quote every cell, and defuse values a spreadsheet would run as a formula.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** CSV of every task the signed-in user can see, optionally for one project. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const p = new URL(request.url).searchParams.get("project");
  const rows = exportRows(user, p && isUuid(p) ? p : null);
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tasks-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
