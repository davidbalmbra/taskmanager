import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { reportParams } from "@/lib/report-params";
import { buildPeopleReport } from "@/lib/user-reports";
import { PageHeader } from "@/components/page-header";
import { ReportTabs } from "../report-tabs";
import { PeopleView } from "./people-view";

export const metadata = { title: "People report" };

export default async function PeopleReportPage(props: PageProps<"/reports/people">) {
  const user = await requireUser();
  if (user.role !== "admin") redirect(`/reports/people/${user.id}`);
  const { days, project } = reportParams(user, await props.searchParams);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="People" subtitle="Pick someone to see everything they've been doing." actions={<ReportTabs me={user} />} />
      <PeopleView data={buildPeopleReport(user, days, project)} />
    </div>
  );
}
