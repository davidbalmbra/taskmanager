"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { Modal } from "@/components/modal";
import { ProjectForm } from "@/components/project-form";
import { deleteProjectAction, setProjectArchivedAction } from "@/app/actions/projects";
import type { Project } from "@/lib/db/schema";

export function ProjectAdminBar({ project }: { project: Project }) {
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <Button variant="subtle" onClick={() => setEdit(true)}><Pencil size={15} /> Edit</Button>
      <Button variant="subtle" disabled={pending} onClick={() => start(() => setProjectArchivedAction(project.id, !project.archived))}>
        {project.archived ? <><ArchiveRestore size={15} /> Restore</> : <><Archive size={15} /> Archive</>}
      </Button>
      <Button variant="danger" onClick={() => setConfirm(true)}><Trash2 size={15} /></Button>

      <Modal open={edit} onClose={() => setEdit(false)} title="Edit project">
        <ProjectForm project={project} onDone={() => setEdit(false)} />
      </Modal>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Delete project?">
        <p className="text-sm text-zinc-300">
          This permanently deletes <strong>{project.name}</strong> and all of its tasks, comments and attachments. Archiving keeps everything instead.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          <Button variant="danger" disabled={pending} onClick={() => start(() => deleteProjectAction(project.id))}>
            <Trash2 size={15} /> Delete forever
          </Button>
        </div>
      </Modal>
    </div>
  );
}
