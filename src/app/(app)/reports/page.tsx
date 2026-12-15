import { requireUser } from "@/lib/auth";
import { buildReport, RANGES, type Range } from "@/lib/reports";
import { isUuid } from "@/lib/ids";
import { reportFilters } from "@/lib/prefs";
import { listVisibleProjects } from "@/lib/access";
import { PageHeader } from "@/components/page-header";
import { ReportsView } from "./reports-view";

export const metadata = { title: "Reports" };

export default async function ReportsPage(props: PageProps<"/reports">) {
  const user = await requireUser();
  const sp = await props.searchParams;
  // With no filters in the address, start from the ones this user last picked.
  const saved = sp.days === undefined && sp.project === undefined ? reportFilters(user.id) : null;
  const days = saved ? saved.days : (RANGES as readonly number[]).includes(Number(sp.days)) ? (Number(sp.days) as Range) : 30;
  let project = saved ? saved.project : typeof sp.project === "string" && isUuid(sp.project) ? sp.project : null;
  if (saved && project && !listVisibleProjects(user).some((p) => p.id === project && !p.archived)) project = null;
  const data = buildReport(user, days, project);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Reports" subtitle="How work is moving across your projects." />
      <ReportsView data={data} />
    </div>
  );
}
