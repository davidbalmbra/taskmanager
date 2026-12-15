"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { Archive, Pencil } from "lucide-react";
import Link from "next/link";
import { TypeToConfirm } from "@/components/type-to-confirm";
import { Button } from "@/components/ui";
import { Modal } from "@/components/modal";
import { ProjectForm } from "@/components/project-form";
import { setProjectArchivedAction } from "@/app/actions/projects";
import type { Project } from "@/lib/db/schema";

type View = "edit" | "archive";

export function ProjectAdminBar({ project, isWorkspaceAdmin }: { project: Project; isWorkspaceAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("edit");
  const [pending, start] = useTransition();

  const close = () => {
    setOpen(false);
    setView("edit");
  };

  const title = view === "edit" ? "Edit project" : "Archive project?";

  return (
    <>
      <Button variant="subtle" onClick={() => setOpen(true)}>
        <Pencil size={15} /> Edit
      </Button>

      <Modal open={open} onClose={close} title={title}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            initial={{ opacity: 0, x: view === "edit" ? -30 : 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: view === "edit" ? 30 : -30 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            {view === "edit" && (
              <>
                <ProjectForm project={project} onDone={close} />
                {isWorkspaceAdmin && (
                  <div className="mt-6 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
                    {project.archived ? (
                      <p className="text-sm text-zinc-300">
                        This project is archived. Restore or delete it from{" "}
                        <Link href="/projects/archived" className="text-violet-300 hover:underline">Archived projects</Link>.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-amber-300">Archive</p>
                          <p className="text-xs text-zinc-400">Hides the project but keeps all of its history. Admins can restore it later.</p>
                        </div>
                        <Button variant="subtle" onClick={() => setView("archive")}>
                          <Archive size={15} /> Archive project
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {view === "archive" && (
              <TypeToConfirm
                phrase={`archive ${project.name}`}
                description={<>Archiving <strong>{project.name}</strong> hides it from the sidebar and dashboard. Its tasks, comments and files are kept, and you can restore it at any time.</>}
                actionLabel="Archive project"
                icon={<Archive size={15} />}
                pending={pending}
                onBack={() => setView("edit")}
                onConfirm={() => start(async () => {
                  await setProjectArchivedAction(project.id, true);
                  close();
                })}
              />
            )}

          </motion.div>
        </AnimatePresence>
      </Modal>
    </>
  );
}
