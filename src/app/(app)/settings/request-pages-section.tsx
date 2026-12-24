"use client";

import { useState, useTransition } from "react";
import { updateRequestsConfigAction } from "@/app/actions/request-pages";
import type { RequestsConfig } from "@/lib/request-pages-shared";
import { SelectMenu } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { FormError } from "@/components/motion";
import { Label } from "@/components/ui";
import { Section } from "./section";

/** Settings > People, admins: what happens with requests sent from people's own pages. */
export function RequestPagesSection({ config: initial, projects, users }: { config: RequestsConfig; projects: { id: string; name: string }[]; users: { id: number; name: string }[] }) {
  const [config, setConfig] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = (patch: Partial<RequestsConfig>) => {
    const old = config;
    setConfig({ ...config, ...patch });
    start(async () => {
      const r = await updateRequestsConfigAction(patch);
      setError(r.error ?? null);
      if (r.error) setConfig(old);
    });
  };
  return (
    <Section title="Request pages" text="Everyone above has a page of their own, opened with a private link. It shows their requests and progress, and lets them send new ones.">
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div>
          <Label>New requests go to</Label>
          <SelectMenu
            label="New requests go to"
            value={config.projectId ?? ""}
            onChange={(v) => save({ projectId: v || null })}
            options={[...(config.projectId ? [] : [{ value: "", label: "A new “Requests” project" }]), ...projects.map((p) => ({ value: p.id, label: p.name }))]}
          />
        </div>
        <div>
          <Label>Assign them to</Label>
          <SelectMenu label="Assign them to" value={config.assigneeId ?? 0} onChange={(v) => save({ assigneeId: v || null })} options={[{ value: 0, label: "No one" }, ...users.map((u) => ({ value: u.id, label: u.name }))]} />
          <p className="mt-1.5 text-xs text-zinc-500">They get the usual “task assigned” email. They need to be a member of the project.</p>
        </div>
      </div>
      <div className="mt-5">
        <Toggle checked={config.linkInEmails} onChange={(v) => save({ linkInEmails: v })} label="Put a link to their page in status update emails" />
      </div>
      <FormError message={error} className="mt-4" />
    </Section>
  );
}
