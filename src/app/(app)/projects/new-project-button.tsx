"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { Modal } from "@/components/modal";
import { ProjectForm } from "@/components/project-form";

export function NewProjectButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} /> New project
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New project">
        <ProjectForm />
      </Modal>
    </>
  );
}
