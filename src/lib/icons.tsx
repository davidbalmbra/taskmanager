import "server-only";
import { Folder, icons, type LucideProps } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { normalizeIconName } from "./icon-names";

const toPascal = (name: string) =>
  name.split("-").map((p) => (p ? p[0].toUpperCase() + p.slice(1) : "")).join("");

/** Renders a project's icon by its stored (kebab-case) Lucide name. Server-side only. */
export function ProjectIcon({ name, ...props }: { name: string } & LucideProps) {
  const n = normalizeIconName(name);
  const Icon = icons[toPascal(n) as keyof typeof icons];
  if (Icon) return <Icon {...props} />;
  // A few names are aliases that only the dynamic loader knows about.
  return <DynamicIcon name={n as IconName} fallback={() => <Folder {...props} />} {...props} />;
}
