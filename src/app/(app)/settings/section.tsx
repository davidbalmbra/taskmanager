import type { ReactNode } from "react";
import { Card } from "@/components/ui";

export function Section({ title, text, children, aside }: { title: string; text?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card className="mb-6 p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {text && <p className="mt-1 max-w-2xl text-sm text-zinc-400">{text}</p>}
        </div>
        {aside}
      </div>
      {children}
    </Card>
  );
}

export function SavedNote({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-emerald-400">{message}</p>;
}
