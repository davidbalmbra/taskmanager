"use client";

import { Folder, type LucideProps } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";

/**
 * Client side of ProjectIcon for names only the dynamic loader knows (aliases and
 * newer icons). The fallback is a function, so it has to live in a client component.
 */
export function DynamicProjectIcon({ name, ...props }: { name: string } & LucideProps) {
  return <DynamicIcon name={name as IconName} fallback={() => <Folder {...props} />} {...props} />;
}
