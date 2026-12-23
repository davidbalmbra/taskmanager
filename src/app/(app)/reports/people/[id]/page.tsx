import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { reportParams } from "@/lib/report-params";
import { buildUserReport } from "@/lib/user-reports";
import { PageHeader } from "@/components/page-header";
import { ReportTabs } from "../../report-tabs";
import { UserReportView } from "./user-report-view";

/** Shared by the title and the page, so the report is built once per request. */
const load = cache(async (id: string, days: string | undefined, project: string | undefined) => {
  const user = await requireUser();
  const p = reportParams(user, { days, project });
  return { user, data: /^\d+$/.test(id) ? buildUserReport(user, Number(id), p.days, p.project) : null };
});

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function fromProps(props: PageProps<"/reports/people/[id]">) {
  const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
  return load(id, one(sp.days), one(sp.project));
}

export async function generateMetadata(props: PageProps<"/reports/people/[id]">): Promise<Metadata> {
  const { data } = await fromProps(props);
  return { title: data ? `${data.person.name}'s activity` : "Reports" };
}

export default async function UserReportPage(props: PageProps<"/reports/people/[id]">) {
  const { user, data } = await fromProps(props);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Reports" subtitle="What someone has been doing, in detail." actions={<ReportTabs me={user} />} />
      <UserReportView data={data} />
    </div>
  );
}
