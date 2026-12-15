"use client";

import { motion } from "motion/react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { POPULAR_ICONS } from "@/lib/icon-names";
import { cn, Input } from "./ui";

const PAGE = 120;

/**
 * Icon names and search keywords, from Lucide's tags.json (lucide-static).
 * Loaded on first use so it never weighs down normal pages.
 */
let tagsPromise: Promise<Record<string, string>> | null = null;
function loadTags() {
  tagsPromise ??= fetch("/icon-tags.json").then((r) => r.json());
  return tagsPromise;
}

export function ProjectIconPreview({ name, size }: { name: string; size: number }) {
  return <DynamicIcon name={name as IconName} size={size} />;
}

export function IconPicker({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [tags, setTags] = useState<Record<string, string> | null>(null);
  const q = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    loadTags().then(setTags, () => setTags({}));
  }, []);

  const total = tags ? Object.keys(tags).length : 0;
  const matches = useMemo(() => {
    if (!q || !tags) return POPULAR_ICONS;
    const words = q.split(/\s+/);
    const scored: [string, number][] = [];
    for (const [name, keywords] of Object.entries(tags)) {
      let score = 0;
      for (const w of words) {
        if (name.startsWith(w)) score += 3;
        else if (name.includes(w)) score += 2;
        else if (keywords.includes(w)) score += 1;
        else {
          score = -1;
          break;
        }
      }
      if (score > 0) scored.push([name, score]);
    }
    return scored.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(([n]) => n);
  }, [q, tags]);
  const shown = matches.slice(0, limit);

  return (
    <div>
      <div className="relative mb-2">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          placeholder={`Search ${total ? total.toLocaleString() + " " : ""}icons… e.g. money, travel, code`}
          className="pl-9"
        />
      </div>
      <div className="h-56 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/20 p-1.5">
        {shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-zinc-500">No icons match “{query}”.</p>
        ) : (
          <div className="grid grid-cols-10 gap-1">
            {shown.map((name) => (
              <motion.button
                type="button"
                key={name}
                title={name}
                aria-label={name}
                onClick={() => onChange(name)}
                whileHover={{ scale: 1.18 }}
                whileTap={{ scale: 0.88 }}
                className={cn(
                  "flex aspect-square cursor-pointer items-center justify-center rounded-lg border transition-colors",
                  value === name ? "border-white/30 bg-white/10 text-white" : "border-transparent text-zinc-500 hover:bg-white/5 hover:text-zinc-200",
                )}
              >
                <DynamicIcon name={name as IconName} size={17} />
              </motion.button>
            ))}
          </div>
        )}
        {matches.length > shown.length && (
          <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mt-2 w-full cursor-pointer rounded-lg py-2 text-xs text-violet-300 hover:bg-white/5">
            Show more ({matches.length - shown.length} left)
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-zinc-500">{q ? `${matches.length} matches` : "Popular icons. Search to see all of them."} Selected: <span className="text-zinc-300">{value}</span></p>
    </div>
  );
}
