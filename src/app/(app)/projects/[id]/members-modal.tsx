"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, useTransition } from "react";
import { ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { Avatar, Badge, Button, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { Spinner } from "@/components/motion";
import { addMemberAction, removeMemberAction, setMemberRoleAction } from "@/app/actions/projects";

type Role = "admin" | "member";
export type Member = { id: number; name: string; email: string; projectRole: Role | "workspace" };
export type Candidate = { id: number; name: string; email: string };

export function MembersButton({
  projectId, members, candidates, canManage, meId,
}: { projectId: string; members: Member[]; candidates: Candidate[]; canManage: boolean; meId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <motion.button
        onClick={() => setOpen(true)}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        className="group mt-3 inline-flex cursor-pointer items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-4 text-sm text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
      >
        {members.length > 0 ? (
          <span className="flex -space-x-2">
            {members.slice(0, 5).map((m, i) => (
              <motion.span key={m.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.05 }}>
                <Avatar name={m.name} userId={m.id} size={26} />
              </motion.span>
            ))}
          </span>
        ) : (
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white/10"><Users size={13} /></span>
        )}
        {members.length} {members.length === 1 ? "member" : "members"}
      </motion.button>
      <Modal open={open} onClose={() => setOpen(false)} title="Project members">
        <MembersList projectId={projectId} members={members} candidates={candidates} canManage={canManage} meId={meId} />
      </Modal>
    </>
  );
}

function MembersList({ projectId, members, candidates, canManage, meId }: { projectId: string; members: Member[]; candidates: Candidate[]; canManage: boolean; meId: number }) {
  const [pending, start] = useTransition();
  const [pick, setPick] = useState("");
  const [role, setRole] = useState<Role>("member");
  const available = useMemo(() => candidates.filter((c) => !members.some((m) => m.id === c.id)), [candidates, members]);

  return (
    <div>
      <p className="mb-4 text-sm text-zinc-400">
        Only members can see this project. <span className="text-zinc-300">Project admins</span> can edit the project and manage members. Workspace admins are always members of every project.
      </p>

      <ul className="-mx-2 max-h-80 space-y-1 overflow-y-auto">
        <AnimatePresence initial={false}>
          {members.map((m, i) => (
            <motion.li
              key={m.id}
              layout
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0, transition: { delay: i * 0.03 } }}
              exit={{ opacity: 0, x: 16, height: 0 }}
              className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.04]"
            >
              <Avatar name={m.name} userId={m.id} size={34} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm">
                  {m.name}
                  {m.id === meId && <span className="text-xs text-zinc-500">(you)</span>}
                </p>
                <p className="truncate text-xs text-zinc-500">{m.email}</p>
              </div>
              {m.projectRole === "workspace" ? (
                <Badge className="bg-violet-500/15 text-violet-300" ><ShieldCheck size={11} /> Workspace admin</Badge>
              ) : canManage ? (
                <>
                  <div className="w-36 shrink-0">
                    <Select
                      value={m.projectRole as Role}
                      disabled={pending}
                      onChange={(e) => start(() => setMemberRoleAction(projectId, m.id, e.target.value as Role))}
                      className="py-1.5 text-xs"
                      aria-label={`Role for ${m.name}`}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Project admin</option>
                    </Select>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => start(() => removeMemberAction(projectId, m.id))}
                    disabled={pending}
                    className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-300"
                    title="Remove from project"
                  >
                    <UserMinus size={15} />
                  </motion.button>
                </>
              ) : (
                <Badge className={m.projectRole === "admin" ? "bg-violet-500/15 text-violet-300" : "bg-white/10 text-zinc-300"}>
                  {m.projectRole === "admin" ? "Project admin" : "Member"}
                </Badge>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
        {members.length === 0 && <li className="px-2 py-6 text-center text-sm text-zinc-500">No members yet.</li>}
      </ul>

      {canManage && (
        <form
          className="mt-5 border-t border-white/[0.06] pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pick) return;
            start(async () => {
              await addMemberAction(projectId, Number(pick), role);
              setPick("");
              setRole("member");
            });
          }}
        >
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-400">Add a person</p>
          {available.length === 0 ? (
            <p className="text-sm text-zinc-500">Everyone in the workspace is already a member.</p>
          ) : (
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Person">
                  <option value="">Choose someone…</option>
                  {available.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                  ))}
                </Select>
              </div>
              <div className="w-36 shrink-0">
                <Select value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Role">
                  <option value="member">Member</option>
                  <option value="admin">Project admin</option>
                </Select>
              </div>
              <Button type="submit" disabled={!pick || pending} className="px-3" aria-label="Add member">
                {pending ? <Spinner /> : <UserPlus size={16} />}
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
