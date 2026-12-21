"use client";

import { useEffect, useState, useTransition } from "react";
import { BellOff, Check, ChevronDown, Plus, UserRound } from "lucide-react";
import { addRequesterAction, listRequestersAction, updateRequesterAction } from "@/app/actions/requesters";
import type { RequesterLite } from "@/lib/requesters";
import { Modal } from "@/components/modal";
import { PopoverPanel, menuKeys, usePopover } from "@/components/popover";
import { Toggle } from "@/components/toggle";
import { FormError, Spinner } from "@/components/motion";
import { Button, Input, Label, cn } from "@/components/ui";

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  /** The current requester's details, so the field can show them before the list loads. */
  current?: RequesterLite | null;
};

/** "Requested by": pick someone from the People list, or add a new person with the + button. */
export function RequesterPicker({ value, onChange, current }: Props) {
  const pop = usePopover({ width: 300, maxHeight: 360 });
  const [people, setPeople] = useState<RequesterLite[] | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  // Someone just added here, to show before the list has loaded.
  const [added, setAdded] = useState<RequesterLite | null>(null);
  const { open, setTrigger } = pop;

  useEffect(() => {
    if (open && !people) listRequestersAction().then(setPeople);
  }, [open, people]);

  const chosen = people?.find((p) => p.id === value) ?? [added, current].find((p) => p && p.id === value) ?? null;
  const q = query.trim().toLowerCase();
  const shown = (people ?? []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.includes(q));

  return (
    <div className="flex items-stretch gap-2">
      <button
        ref={setTrigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={chosen ? `Requested by ${chosen.name}. Change` : "Choose who requested this"}
        onClick={(e) => {
          e.stopPropagation();
          if (!open) setQuery("");
          pop.setOpen((o) => !o);
        }}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-sm outline-none transition-colors hover:border-white/20 focus-visible:border-violet-400/60"
      >
        <UserRound size={15} className="shrink-0 text-zinc-500" />
        {chosen ? (
          <span className="min-w-0 flex-1 truncate">
            <span className="text-white">{chosen.name}</span> <span className="text-zinc-500">{chosen.email}</span>
          </span>
        ) : (
          <span className="flex-1 text-zinc-500">No one</span>
        )}
        {chosen?.unsubscribed && <span title="Unsubscribed from emails"><BellOff size={13} className="shrink-0 text-amber-300/80" /></span>}
        <ChevronDown size={15} className={cn("shrink-0 text-zinc-500 transition-transform", open && "rotate-180")} />
      </button>
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
        title="Add a person"
      >
        <Plus size={14} /> Add
      </button>

      <PopoverPanel pop={pop} label="Requested by">
        <div className="border-b border-white/[0.06] p-2">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                e.currentTarget.parentElement?.nextElementSibling?.querySelector<HTMLElement>("[data-menu-item]")?.focus();
              }
            }}
            placeholder="Search people…"
            aria-label="Search people"
            className="w-full rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-sm text-white outline-none placeholder:text-zinc-500"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1" onKeyDown={menuKeys}>
          {!people ? (
            <div className="flex justify-center py-4"><Spinner /></div>
          ) : (
            <>
              {!q && (
                <Item on={!value} onClick={() => { onChange(null); pop.close(true); }}>
                  <span className="text-zinc-400">No one</span>
                </Item>
              )}
              {shown.map((p) => (
                <Item key={p.id} on={p.id === value} onClick={() => { onChange(p.id); pop.close(true); }}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{p.name}</span>
                    <span className="block truncate text-xs text-zinc-500">{p.email}</span>
                  </span>
                  {p.unsubscribed && <BellOff size={12} className="shrink-0 text-amber-300/80" aria-label="Unsubscribed" />}
                </Item>
              ))}
              {people.length > 0 && shown.length === 0 && <p className="px-2.5 py-2 text-sm text-zinc-500">No one matches “{query}”.</p>}
              {people.length === 0 && <p className="px-2.5 py-2 text-sm text-zinc-500">No people yet.</p>}
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            pop.close(true);
            setAdding(true);
          }}
          className="flex w-full shrink-0 cursor-pointer items-center gap-2 border-t border-white/[0.06] px-3 py-2 text-left text-sm text-violet-300 hover:bg-white/[0.04] hover:text-violet-200"
        >
          <Plus size={14} /> {q ? `Add “${query.trim()}”` : "Add someone new"}
        </button>
      </PopoverPanel>

      <PersonModal
        open={adding}
        initialName={/@/.test(query) ? "" : query.trim()}
        initialEmail={/@/.test(query) ? query.trim() : ""}
        onClose={() => setAdding(false)}
        onSaved={(p) => {
          setPeople((cur) => (cur ? [...cur.filter((c) => c.id !== p.id), p].sort((a, b) => a.name.localeCompare(b.name)) : cur));
          setAdded(p);
          onChange(p.id);
          setAdding(false);
        }}
      />
    </div>
  );
}

function Item({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={on}
      data-menu-item=""
      onClick={onClick}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]",
        on ? "text-white" : "text-zinc-300",
      )}
    >
      {children}
      {on && <Check size={14} className="shrink-0 text-violet-300" />}
    </button>
  );
}

/** Add a person, or edit one (with their email on/off switch). Used by the picker and the People settings tab. */
export function PersonModal({
  open,
  onClose,
  onSaved,
  person,
  initialName = "",
  initialEmail = "",
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (p: RequesterLite) => void;
  person?: RequesterLite | null;
  initialName?: string;
  initialEmail?: string;
}) {
  return (
    <Modal open={open} onClose={onClose} title={person ? "Edit person" : "Add a person"} className="max-w-md">
      {open && <PersonForm key={person?.id ?? "new"} person={person} initialName={initialName} initialEmail={initialEmail} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function PersonForm({ person, initialName, initialEmail, onClose, onSaved }: { person?: RequesterLite | null; initialName: string; initialEmail: string; onClose: () => void; onSaved: (p: RequesterLite) => void }) {
  const [name, setName] = useState(person?.name ?? initialName);
  const [email, setEmail] = useState(person?.email ?? initialEmail);
  const [emailsOn, setEmailsOn] = useState(person ? !person.unsubscribed : true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      // Stop the submit reaching a form this modal was opened from (React events bubble through portals).
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start(async () => {
          const r = person ? await updateRequesterAction(person.id, { name, email, emailsOn }) : await addRequesterAction(name, email);
          if (r.error || !r.requester) return setError(r.error ?? "Couldn't save.");
          onSaved(r.requester);
        });
      }}
      className="space-y-4"
    >
      <div>
        <Label htmlFor="person-name">Name</Label>
        <Input id="person-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!initialName} placeholder="Sam Taylor" required />
      </div>
      <div>
        <Label htmlFor="person-email">Email</Label>
        <Input id="person-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!!initialName} placeholder="sam@example.com" required />
      </div>
      {person && (
        <div className="flex items-start gap-3">
          <Toggle checked={emailsOn} onChange={setEmailsOn} label="" />
          <div>
            <p className="text-sm font-medium">Status update emails</p>
            <p className="text-xs text-zinc-500">{emailsOn ? "They are emailed when a task they requested reaches a belled status." : "Off. They unsubscribed, or someone turned these off."}</p>
          </div>
        </div>
      )}
      {!person && <p className="text-xs text-zinc-500">TheyThey&apos;ll get an email whenever a task they requested changes status, with a link to unsubscribe.apos;re emailed when a task they requested reaches a status with the bell on (Settings › Statuses), with a link to unsubscribe.</p>}
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? <Spinner /> : null} {person ? "Save" : "Add person"}</Button>
      </div>
    </form>
  );
}
