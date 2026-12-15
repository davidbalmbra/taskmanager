"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, useTransition } from "react";
import { UserMinus, UserPlus, Users } from "lucide-react";
import { Avatar, Card, Select, Button, Badge } from "@/components/ui";
import { addMemberAction, removeMemberAction } from "@/app/actions/projects";

type U = { id: number; name: string; email: string; role: "admin" | "user" };

export function MembersPanel({ projectId, members, allUsers, isAdmin }: { projectId: number; members: U[]; allUsers: U[]; isAdmin: boolean }) {
  const [pending, start] = useTransition();
  const [pick, setPick] = useState("");
  const candidates = useMemo(() => allUsers.filter((u) => !members.some((m) => m.id === u.id)), [allUsers, members]);

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2">
        <Users size={16} className="text-violet-300" />
        <h2 className="font-semibold">Members</h2>
        <span className="ml-auto text-xs text-zinc-500">{members.length}</span>
      </div>
      {isAdmin && (
        <p className="mb-4 text-xs text-zinc-500">Only members can see this project. Admins can always see every project.</p>
      )}
      <ul className="space-y-1">
        <AnimatePresence initial={false}>
          {members.map((m) => (
            <motion.li
              key={m.id}
              layout
              initial={{ opacity: 0, x: -16, height: 0 }}
              animate={{ opacity: 1, x: 0, height: "auto" }}
              exit={{ opacity: 0, x: 16, height: 0 }}
              className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.04]"
            >
              <Avatar name={m.name} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{m.name} {m.role === "admin" && <Badge className="ml-1 bg-violet-500/15 text-violet-300">Admin</Badge>}</p>
                <p className="truncate text-xs text-zinc-500">{m.email}</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => start(() => removeMemberAction(projectId, m.id))}
                  disabled={pending}
                  className="cursor-pointer rounded-lg p-1.5 text-zinc-500 opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-300 group-hover:opacity-100"
                  title="Remove from project"
                >
                  <UserMinus size={15} />
                </button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
        {members.length === 0 && <li className="px-2 py-3 text-sm text-zinc-500">No members yet.</li>}
      </ul>
      {isAdmin && candidates.length > 0 && (
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pick) return;
            start(async () => {
              await addMemberAction(projectId, Number(pick));
              setPick("");
            });
          }}
        >
          <Select value={pick} onChange={(e) => setPick(e.target.value)} className="flex-1">
            <option value="">Add a person…</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </Select>
          <Button type="submit" disabled={!pick || pending} className="px-3"><UserPlus size={16} /></Button>
        </form>
      )}
    </Card>
  );
}
