"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { Bell, BellOff, Link2Off, PanelTop, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { deleteRequesterAction, updateRequesterAction } from "@/app/actions/requesters";
import type { RequesterLite } from "@/lib/requesters";
import { PersonModal } from "@/components/tasks/requester-picker";
import { FormError } from "@/components/motion";
import { Avatar, Button, cn } from "@/components/ui";
import type { PersonPage, RequestsConfig } from "@/lib/request-pages-shared";
import { Section } from "./section";
import { CopyIcon, PersonPageModal, useCopy, type PageChoices } from "./person-page-modal";
import { RequestPagesSection } from "./request-pages-section";

export type Person = RequesterLite & { tasks: number };

/** Request page details, for admins only. */
export type PagesProps = PageChoices & { baseUrl: string; byPerson: Record<string, PersonPage>; config: RequestsConfig; users: { id: number; name: string }[] };

/** Settings > People: everyone tasks can be "requested by", with their email switch. */
export function PeoplePanel({ people: initial, isAdmin, pages }: { people: Person[]; isAdmin: boolean; pages: PagesProps | null }) {
  const [people, setPeople] = useState(initial);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [paging, setPaging] = useState<Person | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.includes(q));
  const upsert = (r: RequesterLite) =>
    setPeople((cur) => {
      const old = cur.find((c) => c.id === r.id);
      return [...cur.filter((c) => c.id !== r.id), { ...r, tasks: old?.tasks ?? 0 }].sort((a, b) => a.name.localeCompare(b.name));
    });

  const toggleEmails = (p: Person) => {
    upsert({ ...p, unsubscribed: !p.unsubscribed });
    start(async () => {
      const r = await updateRequesterAction(p.id, { name: p.name, email: p.email, emailsOn: p.unsubscribed });
      if (r.error) {
        upsert(p);
        setError(r.error);
      }
    });
  };

  return (
    <>
    <Section
      title="People"
      text="The people tasks can be requested by. They don't sign in. They're emailed when a task they requested moves to a status with the bell on (Settings › Statuses), with a link to unsubscribe."
      aside={<Button onClick={() => setEditing("new")}><Plus size={15} /> Add person</Button>}
    >
      {people.length > 5 && (
        <div className="relative mb-4 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people…" aria-label="Search people" className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400/60" />
        </div>
      )}
      <FormError message={error} className="mb-3" />
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-zinc-500">
          No one yet. Add people here, or with the Add button under “Requested by” on a task.
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          <AnimatePresence initial={false}>
            {shown.map((p, i) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 10) * 0.03 } }}
                exit={{ opacity: 0, x: 12 }}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <Avatar name={p.name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="truncate text-xs text-zinc-500">{p.email} · {p.tasks} task{p.tasks === 1 ? "" : "s"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleEmails(p)}
                  title={p.unsubscribed ? "Emails are off. Click to turn them back on." : "Emails are on. Click to turn them off."}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                    p.unsubscribed ? "border-amber-400/30 bg-amber-400/10 text-amber-200 hover:border-amber-400/50" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200 hover:border-emerald-400/50",
                  )}
                >
                  {p.unsubscribed ? <BellOff size={12} /> : <Bell size={12} />} {p.unsubscribed ? "Unsubscribed" : "Emails on"}
                </button>
                {pages?.byPerson[p.id] && <PageButtons page={pages.byPerson[p.id]} baseUrl={pages.baseUrl} name={p.name} onOpen={() => setPaging(p)} />}
                <button type="button" onClick={() => setEditing(p)} className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white" title="Edit"><Pencil size={14} /></button>
                {isAdmin &&
                  (confirm === p.id ? (
                    <span className="flex items-center gap-1.5">
                      <Button
                        variant="danger"
                        className="px-2.5 py-1 text-xs"
                        onClick={() => {
                          setConfirm(null);
                          setPeople((cur) => cur.filter((c) => c.id !== p.id));
                          start(async () => void (await deleteRequesterAction(p.id)));
                        }}
                      >
                        Delete
                      </Button>
                      <Button variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => setConfirm(null)}>Keep</Button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirm(p.id)} className="cursor-pointer rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-300" title={p.tasks ? `Delete (their ${p.tasks} task${p.tasks === 1 ? "" : "s"} stay, without a requester)` : "Delete"}><Trash2 size={14} /></button>
                  ))}
              </motion.li>
            ))}
          </AnimatePresence>
          {shown.length === 0 && <li className="py-4 text-sm text-zinc-500">No one matches “{query}”.</li>}
        </ul>
      )}
      <PersonModal
        open={editing !== null}
        person={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={(r) => {
          upsert(r);
          setEditing(null);
        }}
      />
    </Section>
    {pages && (
      <>
        <RequestPagesSection config={pages.config} projects={pages.projects} users={pages.users} />
        <PersonPageModal person={paging} page={paging ? pages.byPerson[paging.id] : undefined} baseUrl={pages.baseUrl} choices={pages} onClose={() => setPaging(null)} />
      </>
    )}
    </>
  );
}

/** Copy the link to someone's request page, or open its settings. */
function PageButtons({ page, baseUrl, name, onOpen }: { page: PersonPage; baseUrl: string; name: string; onOpen: () => void }) {
  const { copied, copy } = useCopy();
  return (
    <span className="flex items-center rounded-full border border-white/10 bg-white/[0.03] text-xs text-zinc-300">
      <button type="button" onClick={onOpen} title={`${name}'s request page`} className="flex cursor-pointer items-center gap-1.5 rounded-l-full py-1 pl-2.5 pr-2 hover:bg-white/5 hover:text-white">
        {page.enabled ? <PanelTop size={12} /> : <Link2Off size={12} className="text-amber-300" />} {page.enabled ? "Page" : "Page off"}
      </button>
      {page.enabled && (
        <button type="button" onClick={() => copy(`${baseUrl}/r/${page.token}`)} title="Copy the link to their page" aria-label={`Copy the link to ${name}'s page`} className="flex cursor-pointer items-center rounded-r-full border-l border-white/10 py-1.5 pl-2 pr-2.5 hover:bg-white/5 hover:text-white">
          <CopyIcon copied={copied} size={12} />
        </button>
      )}
    </span>
  );
}
