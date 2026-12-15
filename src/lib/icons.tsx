import {
  BookOpen, Briefcase, Building2, Camera, Code2, Coffee, Flag, Folder,
  Gamepad2, Globe, Heart, Home, Lightbulb, Leaf, Megaphone, Music, Palette,
  Rocket, ShoppingCart, Star, Target, Users, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";

/** Icons a project can use. Keys are stored in the database. */
export const PROJECT_ICONS: Record<string, LucideIcon> = {
  folder: Folder, rocket: Rocket, briefcase: Briefcase, code: Code2,
  palette: Palette, megaphone: Megaphone, cart: ShoppingCart, heart: Heart,
  star: Star, zap: Zap, globe: Globe, camera: Camera, music: Music,
  book: BookOpen, wrench: Wrench, home: Home, users: Users, target: Target,
  flag: Flag, lightbulb: Lightbulb, leaf: Leaf, coffee: Coffee,
  gamepad: Gamepad2, building: Building2,
};

export const PROJECT_ICON_NAMES = Object.keys(PROJECT_ICONS);

export function projectIcon(name: string): LucideIcon {
  return PROJECT_ICONS[name] ?? Folder;
}

/** Renders a project's icon by its stored name. */
export function ProjectIcon({ name, ...props }: { name: string; size?: number; className?: string; style?: React.CSSProperties }) {
  const Icon = PROJECT_ICONS[name] ?? Folder;
  return <Icon {...props} />;
}
