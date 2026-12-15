"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Modal } from "@/components/modal";
import { Spinner } from "@/components/motion";
import { TypeToConfirm } from "@/components/type-to-confirm";
import { deleteProjectAction, setProjectArchivedAction } from "@/app/actions/projects";

type Item = { id: number; name: string; description: string; taskCount: number; memberCount: number; iconNode: React.ReactNode };

export function ArchivedList({ projects }: { projects: Item[] }) {
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);

  return (
    <>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-white/[0.06]">
          <AnimatePresence initial={true}>
            {projects.map((p, i) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
                exit={{ opacity: 0, x: 40, height: 0 }}
                className="flex items-center gap-4 px-5 py-4"
              >
                {p.iconNode}
                <Link href={`/projects/${p.id}`} className="min-w-0 flex-1 hover:opacity-80">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {p.taskCount} tasks · {p.memberCount} members{p.description ? ` · ${p.description}` : ""}
                  </p>
                </Link>
                <Button
                  variant="subtle"
                  disabled={pending}
                  onClick={() => {
                    setBusyId(p.id);
                    start(() => setProjectArchivedAction(p.id, false));
                  }}
                >
                  {pending && busyId === p.id ? <Spinner /> : <ArchiveRestore size={15} />} Restore
                </Button>
                <Button variant="danger" className="px-3" disabled={pending} onClick={() => setDeleting(p)} title="Delete for good" aria-label={`Delete ${p.name}`}>
                  <Trash2 size={15} />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </Card>

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete project?">
        {deleting && (
          <TypeToConfirm
            phrase={`delete ${deleting.name}`}
            description={<>This permanently deletes <strong>{deleting.name}</strong> with all of its tasks, comments, attachments and history. This can&apos;t be undone.</>}
            actionLabel="Delete forever"
            icon={<Trash2 size={15} />}
            danger
            pending={pending}
            backLabel="Cancel"
            onBack={() => setDeleting(null)}
            onConfirm={() =>
              start(async () => {
                await deleteProjectAction(deleting.id);
                setDeleting(null);
              })
            }
          />
        )}
      </Modal>
    </>
  );
}
