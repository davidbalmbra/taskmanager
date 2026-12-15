"use client";

import { Button, Input, Label } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { useFormAction } from "@/components/use-form-action";
import { changePasswordAction, updateProfileAction } from "@/app/actions/settings";
import { Section, SavedNote } from "./section";
import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Toggle } from "@/components/toggle";
import { setMyNotifyPrefAction } from "@/app/actions/email";
import { TEMPLATE_INFO, type NotifyPrefs } from "@/lib/email/config-types";

type Notify = { prefs: NotifyPrefs; emailOn: boolean; events: Record<keyof NotifyPrefs, boolean> };

export function AccountPanel({ me, notify }: { me: { name: string; email: string }; notify: Notify }) {
  const [profile, onProfile, savingProfile] = useFormAction(updateProfileAction);
  const [pw, onPw, savingPw] = useFormAction(changePasswordAction);
  return (
    <>
      <Section title="Profile" text="Your email is also what you sign in with.">
        <form onSubmit={onProfile} className="max-w-md space-y-4">
          <div><Label htmlFor="p-name">Name</Label><Input id="p-name" name="name" defaultValue={me.name} required /></div>
          <div><Label htmlFor="p-email">Email</Label><Input id="p-email" name="email" type="email" defaultValue={me.email} required /></div>
          <FormError message={profile?.error} />
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={savingProfile}>{savingProfile && <Spinner />} Save profile</Button>
            <SavedNote message={profile?.ok ? profile.message : undefined} />
          </div>
        </form>
      </Section>
      <Section title="Password">
        <form
          onSubmit={(e) => {
            onPw(e);
            e.currentTarget.reset();
          }}
          className="max-w-md space-y-4"
        >
          <div><Label htmlFor="pw-current">Current password</Label><Input id="pw-current" name="current" type="password" required autoComplete="current-password" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="pw-new">New password</Label><Input id="pw-new" name="password" type="password" required minLength={8} autoComplete="new-password" /></div>
            <div><Label htmlFor="pw-confirm">Confirm</Label><Input id="pw-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" /></div>
          </div>
          <FormError message={pw?.error} />
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={savingPw}>{savingPw && <Spinner />} Change password</Button>
            <SavedNote message={pw?.ok ? pw.message : undefined} />
          </div>
        </form>
      </Section>
      <NotifySection {...notify} />
    </>
  );
}

function NotifySection({ prefs, emailOn, events }: Notify) {
  const [state, setState] = useState(prefs);
  const [, start] = useTransition();
  const kinds = (Object.keys(prefs) as (keyof NotifyPrefs)[]).filter((k) => events[k]);
  return (
    <Section
      title="Email notifications"
      text={emailOn ? "Pick which emails you get. You're never emailed about your own changes." : "Email isn't set up for this workspace yet, but you can choose now for when it is."}
    >
      {kinds.length === 0 ? (
        <p className="text-sm text-zinc-500">Your admin has turned off all task emails.</p>
      ) : (
        <ul className="space-y-4">
          {kinds.map((k, i) => (
            <motion.li key={k} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="flex items-center gap-4">
              <Toggle
                checked={state[k]}
                onChange={(v) => {
                  setState((s) => ({ ...s, [k]: v }));
                  start(async () => void (await setMyNotifyPrefAction(k, v)));
                }}
                label=""
              />
              <div>
                <p className="text-sm font-medium">{TEMPLATE_INFO[k].label}</p>
                <p className="text-xs text-zinc-500">{TEMPLATE_INFO[k].text}</p>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </Section>
  );
}
