"use client";

import { Button, Input, Label } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { useFormAction } from "@/components/use-form-action";
import { updateWorkspaceAction } from "@/app/actions/settings";
import { Section, SavedNote } from "./section";

export function WorkspacePanel({ appName }: { appName: string }) {
  const [state, onSubmit, pending] = useFormAction(updateWorkspaceAction);
  return (
    <Section title="Application" text="The name is shown in the sidebar, in the browser tab, on the sign-in page and in emails.">
      <form onSubmit={onSubmit} className="max-w-md space-y-4">
        <div>
          <Label htmlFor="appName">Application name</Label>
          <Input id="appName" name="appName" defaultValue={appName} required maxLength={60} />
        </div>
        <FormError message={state?.error} />
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={pending}>{pending && <Spinner />} Save</Button>
          <SavedNote message={state?.ok ? state.message : undefined} />
        </div>
      </form>
    </Section>
  );
}
