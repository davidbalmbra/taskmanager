"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useFormAction } from "./use-form-action";
import { createProjectAction, updateProjectAction } from "@/app/actions/projects";
import { COLOR_NAMES, COLORS, gradient } from "@/lib/colors";
import { PROJECT_ICONS, ProjectIcon } from "@/lib/icons";
import { Button, Input, Label, Textarea, cn } from "./ui";
import { FormError, Spinner } from "./motion";

type ProjectValues = { id?: number; name: string; description: string; color: string; icon: string };

export function ProjectForm({ project, onDone }: { project?: ProjectValues; onDone?: () => void }) {
  const [state, onSubmit, pending] = useFormAction(project ? updateProjectAction : createProjectAction);
  const [colorName, setColor] = useState(project?.color ?? "violet");
  const [icon, setIcon] = useState(project?.icon ?? "folder");
  const [name, setName] = useState(project?.name ?? "");

  useEffect(() => {
    if (state?.ok) onDone?.();
  }, [state, onDone]);

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {project?.id && <input type="hidden" name="id" value={project.id} />}
      <input type="hidden" name="color" value={colorName} />
      <input type="hidden" name="icon" value={icon} />

      <div className="flex items-center gap-4">
        <motion.span
          key={`${colorName}-${icon}`}
          initial={{ scale: 0.6, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 15 }}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-xl"
          style={{ background: gradient(colorName), boxShadow: `0 10px 30px -8px ${COLORS[colorName as keyof typeof COLORS].hex}` }}
        >
          <ProjectIcon name={icon} size={24} />
        </motion.span>
        <div className="flex-1">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Website" autoFocus />
        </div>
      </div>

      <div>
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" name="description" defaultValue={project?.description} maxLength={2000} placeholder="What is this project about?" />
      </div>

      <div>
        <Label>Colour</Label>
        <div className="flex flex-wrap gap-2">
          {COLOR_NAMES.map((c) => (
            <motion.button
              type="button"
              key={c}
              onClick={() => setColor(c)}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              className={cn("h-8 w-8 cursor-pointer rounded-full ring-offset-2 ring-offset-zinc-900 transition-shadow", colorName === c && "ring-2 ring-white")}
              style={{ background: gradient(c) }}
              aria-label={c}
            />
          ))}
        </div>
      </div>

      <div>
        <Label>Icon</Label>
        <div className="grid grid-cols-8 gap-1.5">
          {Object.entries(PROJECT_ICONS).map(([key, Icon]) => (
            <motion.button
              type="button"
              key={key}
              onClick={() => setIcon(key)}
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.9 }}
              className={cn(
                "flex h-9 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                icon === key ? "border-white/30 bg-white/10 text-white" : "border-transparent text-zinc-500 hover:text-zinc-200",
              )}
              aria-label={key}
            >
              <Icon size={17} />
            </motion.button>
          ))}
        </div>
      </div>

      <FormError message={state?.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />} {project ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
