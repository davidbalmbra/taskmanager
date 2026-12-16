"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/** userId → profile photo URL, for everyone who has uploaded one. */
const AvatarContext = createContext<Record<number, string>>({});

export function AvatarProvider({ photos, children }: { photos: Record<number, string>; children: ReactNode }) {
  return <AvatarContext.Provider value={photos}>{children}</AvatarContext.Provider>;
}

export function useAvatarUrl(userId: number | null | undefined) {
  const photos = useContext(AvatarContext);
  return userId != null ? photos[userId] : undefined;
}

/** A person's photo if they have one, otherwise their initials on a colour from their name. */
export function Avatar({ name, size = 32, userId, src }: { name: string; size?: number; userId?: number | null; src?: string | null }) {
  const fromContext = useAvatarUrl(userId);
  const photo = src === undefined ? fromContext : src ?? undefined;
  const [broken, setBroken] = useState<string | null>(null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  if (photo && broken !== photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small authenticated image; next/image would add nothing here
      <img
        src={photo}
        alt={name}
        title={name}
        width={size}
        height={size}
        onError={() => setBroken(photo)}
        className="inline-block shrink-0 rounded-full bg-zinc-800 object-cover ring-2 ring-zinc-950"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-on-accent ring-2 ring-zinc-950"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `linear-gradient(135deg, hsl(${hue} 80% 60%), hsl(${(hue + 50) % 360} 80% 55%))`,
      }}
      title={name}
    >
      {initials || "?"}
    </span>
  );
}
