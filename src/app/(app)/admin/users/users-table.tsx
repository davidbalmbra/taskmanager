"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, useTransition } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Check, Clock, Copy, KeyRound, Link2, Mail, Pencil, RotateCw, Send, ShieldCheck, UserPlus, UserRound, X } from "lucide-react";
import { inviteUserAction, passwordResetLinkAction, resendInviteAction, revokeInviteAction, updateUserAction } from "@/app/actions/users";
import { Avatar, Badge, Button, Card, Input, Label, cn } from "@/components/ui";
import { Modal } from "@/components/modal";
import { FormError, Spinner } from "@/components/motion";
import { color } from "@/lib/colors";

type Row = { id: number; name: string; email: string; role: "admin" | "user"; active: boolean; lastLoginAt: string | null; createdAt: string };
type ProjectOpt = { id: string; name: string; color: string };
type Invite = { id: string; email: string; role: "admin" | "user"; projects: string[]; expiresAt: string; expired: boolean };
type LinkResult = { ok?: boolean; error?: string; url?: string; emailed?: boolean; emailError?: string };

function ago(iso: string | null) {
  if (!iso) return "Never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function expiresIn(iso: string) {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400_000);
  return days <= 1 ? "Expires today" : `Expires in ${days} days`;
}

export function UsersTable({ users, meId, emailOn, projects, invites }: { users: Row[]; meId: number; emailOn: boolean; projects: ProjectOpt[]; invites: Invite[] }) {
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setInviting(true)}><UserPlus size={16} /> Invite people</Button>
      </div>

      <PendingInvites invites={invites} emailOn={emailOn} />

      <Card className="overflow-hidden">
        <ul className="divide-y divide-white/[0.06]">
          <AnimatePresence initial={true}>
            {users.map((u, i) => (
              <motion.li
                key={u.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, type: "spring", stiffness: 260, damping: 24 }}
                className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.03]"
              >
                <Avatar name={u.name} userId={u.id} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-medium">
                    {u.name}
                    {u.id === meId && <span className="text-xs text-zinc-500">(you)</span>}
                  </p>
                  <p className="truncate text-sm text-zinc-500">{u.email}</p>
                </div>
                <div className="hidden text-right text-xs text-zinc-500 sm:block">
                  <p>Last sign-in</p>
                  <p className="text-zinc-300">{ago(u.lastLoginAt)}</p>
                </div>
                <div className="flex w-36 justify-end gap-1.5">
                  {u.role === "admin" ? (
                    <Badge className="bg-violet-500/15 text-violet-300"><ShieldCheck size={11} /> Admin</Badge>
                  ) : (
                    <Badge className="bg-white/10 text-zinc-300"><UserRound size={11} /> Member</Badge>
                  )}
                  {!u.active && <Badge className="bg-red-500/15 text-red-300">Disabled</Badge>}
                </div>
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setEditing(u)}
                  className="cursor-pointer rounded-lg p-2 text-zinc-500 hover:bg-white/5 hover:text-white"
                  title="Edit"
                >
                  <Pencil size={15} />
                </motion.button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </Card>

      <Modal open={inviting} onClose={() => setInviting(false)} title="Invite people">
        {inviting && <InviteForm emailOn={emailOn} projects={projects} onDone={() => setInviting(false)} />}
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit user">
        {editing && <EditUserForm key={editing.id} user={editing} emailOn={emailOn} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}

/** Read-only link with a copy button (copying needs a direct click, so it lives here). */
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" aria-label="Link" />
      <Button
        type="button"
        variant="subtle"
        onClick={async () => {
          await navigator.clipboard.writeText(url).catch(() => {});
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

function LinkOutcome({ result, who, what }: { result: LinkResult; who: string; what: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="flex flex-col items-center text-center">
        <motion.span
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 18 }}
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-on-accent shadow-lg shadow-violet-500/30"
        >
          {result.emailed ? <Mail size={20} /> : <Link2 size={20} />}
        </motion.span>
        <p className="font-medium">{result.emailed ? `${what} emailed to ${who}` : `${what} ready for ${who}`}</p>
        <p className="mt-1 text-sm text-zinc-400">
          {result.emailed
            ? "You can also copy the link below and send it yourself."
            : result.emailError
              ? `The email couldn't be sent (${result.emailError}). Copy the link and send it yourself.`
              : "Email isn't set up, so copy this link and send it to them yourself."}
        </p>
      </div>
      {result.url && <CopyLink url={result.url} />}
      <p className="text-center text-xs text-zinc-500">The link works once. Making a new one cancels this one.</p>
    </motion.div>
  );
}

function InviteForm({ emailOn, projects, onDone }: { emailOn: boolean; projects: ProjectOpt[]; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [picked, setPicked] = useState<string[]>([]);
  const [result, setResult] = useState<LinkResult | null>(null);
  const [pending, start] = useTransition();

  if (result?.ok) {
    return (
      <div className="space-y-5">
        <LinkOutcome result={result} who={email} what="Invitation" />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => { setResult(null); setEmail(""); setPicked([]); setRole("user"); }}>Invite another</Button>
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setResult(await inviteUserAction({ email, role, projectIds: role === "admin" ? [] : picked })));
      }}
      className="space-y-5"
    >
      <div>
        <Label htmlFor="inv-email">Email</Label>
        <Input id="inv-email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
      </div>
      <div>
        <Label>Role</Label>
        <div className="grid grid-cols-2 gap-2">
          {([
            ["user", "Member", "Sees only the projects they're added to", UserRound],
            ["admin", "Admin", "Sees everything and manages the workspace", ShieldCheck],
          ] as const).map(([id, label, text, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRole(id)}
              aria-pressed={role === id}
              className={cn("relative cursor-pointer rounded-xl border p-3 text-left transition-colors", role === id ? "border-violet-400/60" : "border-white/10 hover:border-white/20")}
            >
              {role === id && <motion.span layoutId="inv-role" className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
              <span className="relative flex items-center gap-2 text-sm font-medium"><Icon size={15} className={role === id ? "text-violet-300" : "text-zinc-500"} /> {label}</span>
              <span className="relative mt-1 block text-xs text-zinc-500">{text}</span>
            </button>
          ))}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {role === "user" && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <Label>Projects</Label>
            {projects.length === 0 ? (
              <p className="text-sm text-zinc-500">No projects yet. You can add them to projects later.</p>
            ) : (
              <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto p-0.5">
                {projects.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <motion.button
                      key={p.id}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => toggle(p.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                        on ? "border-transparent text-white" : "border-white/10 text-zinc-400 hover:border-white/25",
                      )}
                      style={on ? { background: `${color(p.color).hex}33`, boxShadow: `inset 0 0 0 1px ${color(p.color).hex}80` } : undefined}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: color(p.color).hex }} />
                      {p.name}
                      {on && <Check size={13} />}
                    </motion.button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <FormError message={result?.error} />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">They choose their own name and password.</p>
        <Button type="submit" disabled={pending || !email}>
          {pending ? <Spinner /> : emailOn ? <Send size={15} /> : <Link2 size={15} />} {emailOn ? "Send invite" : "Create invite link"}
        </Button>
      </div>
    </form>
  );
}

function PendingInvites({ invites, emailOn }: { invites: Invite[]; emailOn: boolean }) {
  const [shown, setShown] = useState<{ email: string; result: LinkResult } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  if (invites.length === 0) return null;

  const link = (inv: Invite, send: boolean) =>
    start(async () => {
      setBusy(inv.id);
      const r = await resendInviteAction(inv.id, send);
      setBusy(null);
      setShown({ email: inv.email, result: r });
    });

  return (
    <>
      <Card className="mb-4 overflow-hidden">
        <p className="border-b border-white/[0.06] px-5 py-3 text-xs font-medium uppercase tracking-wider text-zinc-500">Pending invites · {invites.length}</p>
        <ul className="divide-y divide-white/[0.06]">
          <AnimatePresence initial={false}>
            {invites.map((inv) => (
              <motion.li key={inv.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30, height: 0 }} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-white/20 text-zinc-500"><Mail size={15} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{inv.email}</p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-zinc-500">
                    <Clock size={11} /> <span className={inv.expired ? "text-red-300" : undefined}>{inv.expired ? "Expired" : expiresIn(inv.expiresAt)}</span>
                    {inv.role === "admin" ? " · Admin" : inv.projects.length ? ` · ${inv.projects.join(", ")}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {busy === inv.id && <Spinner />}
                  {emailOn && (
                    <Button variant="ghost" className="py-1.5 text-xs" onClick={() => link(inv, true)} title="Send a new invite email">
                      <RotateCw size={13} /> Resend
                    </Button>
                  )}
                  <Button variant="ghost" className="py-1.5 text-xs" onClick={() => link(inv, false)} title="Get a new invite link">
                    <Link2 size={13} /> Copy link
                  </Button>
                  <Button variant="ghost" className="py-1.5 text-xs text-zinc-500 hover:text-red-300" onClick={() => start(() => revokeInviteAction(inv.id))} aria-label={`Revoke invite for ${inv.email}`}>
                    <X size={14} />
                  </Button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </Card>
      <Modal open={!!shown} onClose={() => setShown(null)} title="Invite link">
        {shown && (shown.result.error ? <FormError message={shown.result.error} /> : <LinkOutcome result={shown.result} who={shown.email} what="Invitation" />)}
      </Modal>
    </>
  );
}

function EditUserForm({ user, emailOn, onDone }: { user: Row; emailOn: boolean; onDone: () => void }) {
  const [state, onSubmit, pending] = useFormAction(updateUserAction);
  const [reset, setReset] = useState<LinkResult | null>(null);
  const [resetting, startReset] = useTransition();
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  if (reset?.ok) {
    return (
      <div className="space-y-5">
        <LinkOutcome result={reset} who={user.email} what="Password reset link" />
        <div className="flex justify-end"><Button onClick={onDone}>Done</Button></div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <div><Label htmlFor="eu-name">Name</Label><Input id="eu-name" name="name" required defaultValue={user.name} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label htmlFor="eu-email">Email</Label><Input id="eu-email" name="email" type="email" required defaultValue={user.email} /></div>
        <div>
          <Label htmlFor="eu-role">Role</Label>
          <select id="eu-role" name="role" defaultValue={user.role} className="w-full appearance-none rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400/60 [&>option]:bg-zinc-900">
            <option value="user">Member</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-sm">
        <input type="checkbox" name="active" defaultChecked={user.active} className="h-4 w-4 accent-violet-500" />
        Account active (can sign in)
      </label>
      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
        <KeyRound size={16} className="text-zinc-500" />
        <p className="flex-1 text-sm text-zinc-400">Forgot their password? Send a link so they can choose a new one.</p>
        <Button
          type="button"
          variant="subtle"
          className="py-1.5 text-xs"
          disabled={resetting || !user.active}
          onClick={() => startReset(async () => setReset(await passwordResetLinkAction(user.id)))}
        >
          {resetting ? <Spinner /> : emailOn ? <Send size={13} /> : <Link2 size={13} />} {emailOn ? "Email reset link" : "Get reset link"}
        </Button>
      </div>
      <FormError message={state?.error ?? reset?.error} />
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending && <Spinner />} Save</Button></div>
    </form>
  );
}
