"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, useTransition } from "react";
import { Link2, Check, CircleSlash, Eye, KeyRound, Mail, Send, Server, Sparkles, Sun } from "lucide-react";
import { Badge, Button, Input, Label, Select, cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { Modal } from "@/components/modal";
import { Toggle } from "@/components/toggle";
import { saveEmailSettingsAction, sendMyDigestAction, sendTestEmailAction, setEmailEventAction } from "@/app/actions/email";
import { SYSTEM_TEMPLATES, TEMPLATE_INFO, type EmailEvents, type Provider } from "@/lib/email/config-types";
import { Section, SavedNote } from "./section";

export type EmailPanelProps = {
  config: {
    provider: Provider;
    fromEmail: string;
    fromName: string;
    smtp: { host: string; port: number; secure: boolean; user: string; hasPass: boolean };
    hasApiKey: boolean;
  };
  ready: boolean;
  appUrl: string;
  timezone: string;
  serverTimezone: string;
  digestHour: number;
  events: EmailEvents;
  previews: Record<string, { subject: string; html: string }>;
  log: { id: number; to: string; subject: string; template: string; status: "sent" | "failed" | "skipped"; error: string | null; createdAt: string }[];
};

const PROVIDER_CARDS: { id: Provider; name: string; text: string; icon: typeof Mail }[] = [
  { id: "none", name: "Off", text: "Don't send email", icon: CircleSlash },
  { id: "smtp", name: "SMTP", text: "Any mail server, Gmail, Mailgun, SES…", icon: Server },
  { id: "resend", name: "Resend", text: "API key from resend.com", icon: Sparkles },
  { id: "postmark", name: "Postmark", text: "Server token from postmarkapp.com", icon: Send },
];

export function EmailPanel(props: EmailPanelProps) {
  return (
    <>
      <ProviderSection {...props} />
      <NotificationsSection events={props.events} previews={props.previews} ready={props.ready} />
      <LogSection log={props.log} />
    </>
  );
}

function ProviderSection(props: EmailPanelProps) {
  const c = props.config;
  const [provider, setProvider] = useState<Provider>(c.provider);
  const [fromEmail, setFromEmail] = useState(c.fromEmail);
  const [fromName, setFromName] = useState(c.fromName);
  const [smtp, setSmtp] = useState({ host: c.smtp.host, port: String(c.smtp.port), secure: c.smtp.secure, user: c.smtp.user, pass: "" });
  const [apiKey, setApiKey] = useState("");
  const [appUrl, setAppUrl] = useState(props.appUrl);
  const [timezone, setTimezone] = useState(props.timezone);
  const [digestHour, setDigestHour] = useState(String(props.digestHour));
  const [result, setResult] = useState<{ error?: string; message?: string } | null>(null);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);

  const save = () =>
    startSave(async () => {
      const r = await saveEmailSettingsAction({
        provider,
        fromEmail,
        fromName,
        smtp: { host: smtp.host, port: Number(smtp.port) || 587, secure: smtp.secure, user: smtp.user, pass: smtp.pass },
        apiKey,
        appUrl,
        timezone,
        digestHour: Number(digestHour),
      });
      setResult(r);
      if (r.ok) {
        setApiKey("");
        setSmtp((s) => ({ ...s, pass: "" }));
      }
    });

  const test = () => startTest(async () => setResult(await sendTestEmailAction()));
  const keySaved = c.hasApiKey && provider === c.provider;

  return (
    <Section
      title="Email provider"
      text="Send task notifications through your own mail service. Keys are stored in the app's database and never shown again after saving."
      aside={
        <Badge className={props.ready ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.06] text-zinc-400"}>
          <span className={cn("h-1.5 w-1.5 rounded-full", props.ready ? "animate-pulse bg-emerald-400" : "bg-zinc-500")} />
          {props.ready ? "Sending" : "Not set up"}
        </Badge>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PROVIDER_CARDS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProvider(p.id)}
            aria-pressed={provider === p.id}
            className={cn(
              "relative cursor-pointer overflow-hidden rounded-xl border p-4 text-left transition-colors",
              provider === p.id ? "border-violet-400/60" : "border-white/10 hover:border-white/20",
            )}
          >
            {provider === p.id && (
              <motion.span layoutId="provider-glow" className="absolute inset-0 bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <span className="relative flex items-center justify-between">
              <p.icon size={18} className={provider === p.id ? "text-violet-300" : "text-zinc-500"} />
              {provider === p.id && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent">
                  <Check size={12} />
                </motion.span>
              )}
            </span>
            <span className="relative mt-3 block text-sm font-semibold">{p.name}</span>
            <span className="relative mt-0.5 block text-xs text-zinc-500">{p.text}</span>
          </button>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {provider !== "none" && (
          <motion.div key="fields" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-4 pt-6 sm:grid-cols-2">
              <div>
                <Label htmlFor="em-from">From address</Label>
                <Input id="em-from" type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} placeholder="tasks@yourdomain.com" />
              </div>
              <div>
                <Label htmlFor="em-name">From name</Label>
                <Input id="em-name" value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="Taskmanager" />
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {provider === "smtp" ? (
                  <motion.div key="smtp" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="grid gap-4 sm:col-span-2 sm:grid-cols-6">
                    <div className="sm:col-span-4">
                      <Label htmlFor="em-host">SMTP host</Label>
                      <Input id="em-host" value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} placeholder="smtp.example.com" />
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor="em-port">Port</Label>
                      <Input
                        id="em-port"
                        inputMode="numeric"
                        value={smtp.port}
                        onChange={(e) => {
                          const port = e.target.value.replace(/\D/g, "");
                          setSmtp({ ...smtp, port, secure: port === "465" ? true : port === "587" || port === "25" ? false : smtp.secure });
                        }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Label htmlFor="em-user">Username</Label>
                      <Input id="em-user" value={smtp.user} onChange={(e) => setSmtp({ ...smtp, user: e.target.value })} autoComplete="off" />
                    </div>
                    <div className="sm:col-span-3">
                      <Label htmlFor="em-pass">Password</Label>
                      <Input id="em-pass" type="password" value={smtp.pass} onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })} placeholder={c.smtp.hasPass ? "•••••••• saved, leave blank to keep" : ""} autoComplete="new-password" />
                    </div>
                    <div className="sm:col-span-6">
                      <Toggle checked={smtp.secure} onChange={(v) => setSmtp({ ...smtp, secure: v })} label="Use TLS from the start (port 465). Leave off for STARTTLS on 587." />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="api" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="sm:col-span-2">
                    <Label htmlFor="em-key">{provider === "resend" ? "Resend API key" : "Postmark server token"}</Label>
                    <div className="relative">
                      <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                      <Input id="em-key" type="password" className="pl-10" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={keySaved ? "•••••••• saved, leave blank to keep" : provider === "resend" ? "re_…" : "Server API token"} autoComplete="off" />
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-500">The From address must be on a domain you&apos;ve verified with {provider === "resend" ? "Resend" : "Postmark"}.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-6 grid gap-4 border-t border-white/[0.06] pt-6 sm:grid-cols-6">
        <div className="sm:col-span-6">
          <Label htmlFor="em-url">App address</Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input id="em-url" className="pl-10" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} placeholder="https://tasks.yourdomain.com" />
            </div>
            <Button type="button" variant="subtle" onClick={() => setAppUrl(window.location.origin)}>Use this address</Button>
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">Links in emails point here.</p>
        </div>
        <div className="sm:col-span-4">
          <Label htmlFor="em-tz">Time zone</Label>
          <Select id="em-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            <option value="">Server default ({props.serverTimezone})</option>
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="em-hour">Daily digest at</Label>
          <Select id="em-hour" value={digestHour} onChange={(e) => setDigestHour(e.target.value)}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </Select>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={saving}>{saving && <Spinner />} Save</Button>
        <Button type="button" variant="subtle" onClick={test} disabled={testing || !props.ready}>
          {testing ? <Spinner /> : <Send size={14} />} Send me a test
        </Button>
        <SavedNote message={result?.message} />
      </div>
      <FormError message={result?.error} className="mt-4" />
    </Section>
  );
}

function NotificationsSection({ events, previews, ready }: { events: EmailEvents; previews: EmailPanelProps["previews"]; ready: boolean }) {
  const [state, setState] = useState(events);
  const [preview, setPreview] = useState<keyof EmailEvents | keyof typeof SYSTEM_TEMPLATES | null>(null);
  const [, start] = useTransition();
  const [digest, startDigest] = useTransition();
  const [digestResult, setDigestResult] = useState<{ error?: string; message?: string } | null>(null);
  const p = preview ? previews[preview] : null;

  return (
    <Section title="Notifications" text="Choose which emails the workspace sends. Everyone can also turn each one off for themselves under My account. Nobody is emailed about their own changes.">
      <ul className="divide-y divide-white/[0.06]">
        {(Object.keys(TEMPLATE_INFO) as (keyof EmailEvents)[]).map((k, i) => (
          <motion.li key={k} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="flex flex-wrap items-center gap-4 py-3.5">
            <Toggle
              checked={state[k]}
              onChange={(v) => {
                setState((s) => ({ ...s, [k]: v }));
                start(async () => void (await setEmailEventAction(k, v)));
              }}
              label=""
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{TEMPLATE_INFO[k].label}</p>
              <p className="text-xs text-zinc-500">{TEMPLATE_INFO[k].text}</p>
            </div>
            {k === "digest" && (
              <Button type="button" variant="ghost" className="py-1.5 text-xs" disabled={!ready || digest} onClick={() => startDigest(async () => setDigestResult(await sendMyDigestAction()))}>
                {digest ? <Spinner /> : <Sun size={13} />} Send mine now
              </Button>
            )}
            <Button type="button" variant="subtle" className="py-1.5 text-xs" onClick={() => setPreview(k)} aria-label={`Preview ${TEMPLATE_INFO[k].label}`}>
              <Eye size={13} /> Preview
            </Button>
          </motion.li>
        ))}
        {(Object.keys(SYSTEM_TEMPLATES) as (keyof typeof SYSTEM_TEMPLATES)[]).map((k) => (
          <li key={k} className="flex flex-wrap items-center gap-4 py-3.5">
            <Badge className="w-11 justify-center bg-white/[0.06] text-zinc-400">Always</Badge>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{SYSTEM_TEMPLATES[k].label}</p>
              <p className="text-xs text-zinc-500">{SYSTEM_TEMPLATES[k].text}</p>
            </div>
            <Button type="button" variant="subtle" className="py-1.5 text-xs" onClick={() => setPreview(k)} aria-label={`Preview ${SYSTEM_TEMPLATES[k].label}`}>
              <Eye size={13} /> Preview
            </Button>
          </li>
        ))}
      </ul>
      {digestResult && <p className={cn("mt-2 text-xs", digestResult.error ? "text-red-300" : "text-emerald-400")}>{digestResult.error ?? digestResult.message}</p>}

      <Modal open={!!p} onClose={() => setPreview(null)} title={preview ? `${(preview in TEMPLATE_INFO ? TEMPLATE_INFO[preview as keyof EmailEvents] : SYSTEM_TEMPLATES[preview as keyof typeof SYSTEM_TEMPLATES]).label} email` : ""}>
        {p && (
          <div>
            <p className="mb-3 truncate text-sm">
              <span className="text-zinc-500">Subject: </span>
              {p.subject}
            </p>
            <iframe title="Email preview" srcDoc={p.html} sandbox="" className="h-[60vh] w-full rounded-xl border border-white/10 bg-white" />
          </div>
        )}
      </Modal>
    </Section>
  );
}

function LogSection({ log }: { log: EmailPanelProps["log"] }) {
  if (log.length === 0) return null;
  return (
    <Section title="Recent emails" text="The last emails the app tried to send, newest first.">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-zinc-500">
              <th className="pb-2 font-medium">When</th>
              <th className="pb-2 font-medium">To</th>
              <th className="pb-2 font-medium">Subject</th>
              <th className="pb-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {log.map((l) => (
              <tr key={l.id} className="align-top">
                <td className="whitespace-nowrap py-2 pr-4 text-xs text-zinc-500">{new Date(l.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="py-2 pr-4 text-zinc-300">{l.to}</td>
                <td className="max-w-xs truncate py-2 pr-4 text-zinc-300" title={l.subject}>{l.subject}</td>
                <td className="py-2">
                  <Badge
                    className={cn(
                      l.status === "sent" && "bg-emerald-500/15 text-emerald-300",
                      l.status === "failed" && "bg-red-500/15 text-red-300",
                      l.status === "skipped" && "bg-white/[0.06] text-zinc-400",
                    )}
                  >
                    {l.status}
                  </Badge>
                  {l.error && <p className="mt-1 max-w-xs text-xs text-zinc-500">{l.error}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
