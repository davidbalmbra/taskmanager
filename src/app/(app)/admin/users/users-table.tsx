"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Pencil, Plus, ShieldCheck, UserRound } from "lucide-react";
import { createUserAction, updateUserAction } from "@/app/actions/users";
import { Avatar, Badge, Button, Card, Input, Label, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { FormError, Spinner } from "@/components/motion";

type Row = { id: number; name: string; email: string; role: "admin" | "user"; active: boolean; lastLoginAt: string | null; createdAt: string };

function ago(iso: string | null) {
  if (!iso) return "Never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function UsersTable({ users, meId, canWelcome }: { users: Row[]; meId: number; canWelcome: boolean }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setAdding(true)}><Plus size={16} /> Add user</Button>
      </div>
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
                <Avatar name={u.name} size={38} />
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

      <Modal open={adding} onClose={() => setAdding(false)} title="Add user">
        <CreateUserForm onDone={() => setAdding(false)} canWelcome={canWelcome} />
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit user">
        {editing && <EditUserForm key={editing.id} user={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}

function CreateUserForm({ onDone, canWelcome }: { onDone: () => void; canWelcome: boolean }) {
  const [state, onSubmit, pending] = useFormAction(createUserAction);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><Label htmlFor="cu-name">Name</Label><Input id="cu-name" name="name" required autoFocus /></div>
      <div><Label htmlFor="cu-email">Email</Label><Input id="cu-email" name="email" type="email" required /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label htmlFor="cu-password">Password</Label><Input id="cu-password" name="password" type="password" required minLength={8} autoComplete="new-password" /></div>
        <div>
          <Label htmlFor="cu-role">Role</Label>
          <Select id="cu-role" name="role" defaultValue="user">
            <option value="user">Member</option>
            <option value="admin">Admin</option>
          </Select>
        </div>
      </div>
      {canWelcome ? (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-sm">
          <input type="checkbox" name="sendWelcome" defaultChecked className="h-4 w-4 accent-violet-500" />
          Send a welcome email with a sign-in link
        </label>
      ) : (
        <p className="text-xs text-zinc-500">Set up email in Settings to send welcome emails too.</p>
      )}
      <p className="text-xs text-zinc-500">The password is never emailed. Share it with them directly.</p>
      <FormError message={state?.error} />
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending && <Spinner />} Add user</Button></div>
    </form>
  );
}

function EditUserForm({ user, onDone }: { user: Row; onDone: () => void }) {
  const [state, onSubmit, pending] = useFormAction(updateUserAction);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <div><Label htmlFor="eu-name">Name</Label><Input id="eu-name" name="name" required defaultValue={user.name} /></div>
      <div><Label htmlFor="eu-email">Email</Label><Input id="eu-email" name="email" type="email" required defaultValue={user.email} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="eu-role">Role</Label>
          <Select id="eu-role" name="role" defaultValue={user.role}>
            <option value="user">Member</option>
            <option value="admin">Admin</option>
          </Select>
        </div>
        <div><Label htmlFor="eu-password">New password</Label><Input id="eu-password" name="password" type="password" minLength={8} placeholder="Leave blank to keep" autoComplete="new-password" /></div>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-sm">
        <input type="checkbox" name="active" defaultChecked={user.active} className="h-4 w-4 accent-violet-500" />
        Account active (can sign in)
      </label>
      <FormError message={state?.error} />
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending && <Spinner />} Save</Button></div>
    </form>
  );
}
