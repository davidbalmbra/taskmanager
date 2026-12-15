"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Check, Copy, KeyRound, Plug, Plus, Sparkles, Terminal, Trash2 } from "lucide-react";
import { Button, Input, Label, cn } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { SelectMenu } from "@/components/popover";
import { createTokenAction, revokeTokenAction } from "@/app/actions/tokens";
import { Section } from "./section";

export type TokenRow = {
  id: number;
  kind: "personal" | "oauth";
  name: string;
  prefix: string;
  scope: "read" | "write";
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  refreshExpiresAt: string | null;
};

export type ClaudePanelProps = { mcpUrl: string; publicUrl: boolean; tokens: TokenRow[]; tools: readonly (readonly [string, string])[] };

function CopyField({ value, label, mono = true }: { value: string; label: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className={cn(mono && "font-mono text-xs")} aria-label={label} />
      <Button
        type="button"
        variant="subtle"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(value).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={copied ? "y" : "n"} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="flex items-center gap-1.5">
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
          </motion.span>
        </AnimatePresence>
      </Button>
    </div>
  );
}

const ago = (iso: string | null) => {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-semibold text-on-accent">{n}</span>
      <span className="pt-0.5 text-sm text-zinc-300">{children}</span>
    </li>
  );
}

export function ClaudePanel({ mcpUrl, publicUrl, tokens, tools }: ClaudePanelProps) {
  const apps = tokens.filter((t) => t.kind === "oauth");
  const personal = tokens.filter((t) => t.kind === "personal");
  return (
    <>
      <Section
        title="Connect Claude"
        text="Let Claude read and manage your tasks, for example “audit this website, then add what's outstanding to the Website project”. Claude acts as you and only sees the projects you can see."
        aside={<Sparkles className="text-violet-300" size={22} />}
      >
        <Label>MCP server URL</Label>
        <CopyField value={mcpUrl} label="MCP server URL" />
        {!publicUrl && (
          <p className="mt-2 text-xs text-amber-300/90">
            This address comes from your browser. An admin can set the public App URL in Settings › Email so links and the Claude connection always use your real subdomain.
          </p>
        )}
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
            <h3 className="mb-3 flex items-center gap-2 font-medium"><Bot size={16} className="text-violet-300" /> Claude app (web, desktop, mobile)</h3>
            <ol className="space-y-3">
              <Step n={1}>In Claude, open Settings › Connectors and choose Add custom connector.</Step>
              <Step n={2}>Paste the URL above and click Add, then Connect.</Step>
              <Step n={3}>Sign in here if asked, choose the access, and click Allow.</Step>
            </ol>
            <p className="mt-3 text-xs text-zinc-500">Claude&apos;s servers make the calls, so this needs your public HTTPS address, reachable from the internet.</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
            <h3 className="mb-3 flex items-center gap-2 font-medium"><Terminal size={16} className="text-violet-300" /> Claude Code</h3>
            <p className="mb-2 text-sm text-zinc-400">Run this, then type <code className="rounded bg-white/10 px-1">/mcp</code> in Claude Code to sign in:</p>
            <CopyField value={`claude mcp add --transport http taskmanager ${mcpUrl}`} label="Claude Code command" />
            <p className="mt-3 text-xs text-zinc-500">Works on your local network too. Prefer a token? Add <code className="rounded bg-white/10 px-1">--header &quot;Authorization: Bearer YOUR_TOKEN&quot;</code> with a personal token from below.</p>
          </div>
        </div>
        <div className="mt-6">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500">What Claude can do</p>
          <div className="flex flex-wrap gap-2">
            {tools.map(([name, text], i) => (
              <motion.span
                key={name}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                title={name}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-300"
              >
                {text}
              </motion.span>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Connected apps" text="Apps you've connected by signing in. Disconnecting stops them at once." aside={<Plug className="text-zinc-500" size={20} />}>
        {apps.length === 0 ? <p className="text-sm text-zinc-500">Nothing connected yet.</p> : <TokenList rows={apps} />}
      </Section>

      <Section title="Personal API tokens" text="For tools that can't sign in, such as scripts or a Claude Code setup that sends a header. Treat a token like a password." aside={<KeyRound className="text-zinc-500" size={20} />}>
        <NewToken />
        {personal.length > 0 && <div className="mt-6"><TokenList rows={personal} /></div>}
      </Section>
    </>
  );
}

function TokenList({ rows }: { rows: TokenRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [, start] = useTransition();
  return (
    <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08]">
      <AnimatePresence initial={false}>
        {rows.map((t) => {
          const expired = t.kind === "personal" && t.expiresAt && new Date(t.expiresAt) < new Date();
          return (
            <motion.li key={t.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {t.name}
                  {t.kind === "personal" && <span className="ml-2 font-mono text-xs text-zinc-500">{t.prefix}…</span>}
                </p>
                <p className="text-xs text-zinc-500">
                  {t.scope === "write" ? "Read and change" : "Read only"} · {t.kind === "oauth" ? "connected" : "created"} {date(t.createdAt)} · last used {ago(t.lastUsedAt)}
                  {t.kind === "personal" && (t.expiresAt ? (expired ? " · expired" : ` · expires ${date(t.expiresAt)}`) : " · never expires")}
                </p>
              </div>
              <Button
                variant="danger"
                className="px-3 py-1.5 text-xs"
                disabled={busy === t.id}
                onClick={() => {
                  setBusy(t.id);
                  start(async () => {
                    await revokeTokenAction(t.id);
                    router.refresh();
                    setBusy(null);
                  });
                }}
              >
                {busy === t.id ? <Spinner /> : <Trash2 size={13} />} {t.kind === "oauth" ? "Disconnect" : "Revoke"}
              </Button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

function NewToken() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"write" | "read">("write");
  const [expires, setExpires] = useState<"30" | "90" | "365" | "never">("90");
  const [token, setToken] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (token) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.07] p-5">
        <p className="mb-1 text-sm font-medium text-emerald-300">Your new token</p>
        <p className="mb-3 text-xs text-zinc-400">Copy it now. For your security it won&apos;t be shown again.</p>
        <CopyField value={token} label="API token" />
        <Button variant="ghost" className="mt-3" onClick={() => setToken(undefined)}>Done</Button>
      </motion.div>
    );
  }
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const r = await createTokenAction({ name, scope, expiresDays: expires === "never" ? null : (Number(expires) as 30 | 90 | 365) });
          if (r.error) return setError(r.error);
          setToken(r.token);
          setName("");
          router.refresh();
        });
      }}
    >
      <div>
        <Label htmlFor="tok-name">Token name</Label>
        <Input id="tok-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Claude Code on my laptop" maxLength={80} />
      </div>
      <div>
        <Label>Access</Label>
        <SelectMenu
          label="Access"
          value={scope}
          onChange={setScope}
          options={[{ value: "write", label: "Read and change" }, { value: "read", label: "Read only" }]}
          className="h-[42px]"
        />
      </div>
      <div>
        <Label>Expires</Label>
        <SelectMenu
          label="Expires"
          value={expires}
          onChange={setExpires}
          options={[{ value: "30", label: "In 30 days" }, { value: "90", label: "In 90 days" }, { value: "365", label: "In a year" }, { value: "never", label: "Never" }]}
          className="h-[42px]"
        />
      </div>
      <Button type="submit" disabled={pending}>{pending ? <Spinner /> : <Plus size={15} />} Create token</Button>
      <FormError message={error} className="sm:col-span-4" />
    </form>
  );
}
