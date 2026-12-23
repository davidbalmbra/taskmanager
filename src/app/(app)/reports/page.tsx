import { requireUser } from "@/lib/auth";
import { buildReport } from "@/lib/reports";
import { reportParams } from "@/lib/report-params";
import { PageHeader } from "@/components/page-header";
import { ReportTabs } from "./report-tabs";
import { ReportsView } from "./reports-view";

export const metadata = { title: "Reports" };

export default async function ReportsPage(props: PageProps<"/reports">) {
  const user = await requireUser();
  const { days, project } = reportParams(user, await props.searchParams);
  const data = buildReport(user, days, project);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Reports" subtitle="How work is moving across your projects." actions={<ReportTabs me={user} />} />
      <ReportsView data={data} me={user} />
    </div>
  );
}
