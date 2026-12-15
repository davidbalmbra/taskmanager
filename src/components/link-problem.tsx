import Link from "next/link";
import { LinkIcon } from "lucide-react";
import { Card } from "@/components/ui";

export function LinkProblem({ message }: { message: string }) {
  return (
    <Card className="w-full max-w-sm p-8 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400">
        <LinkIcon size={20} />
      </span>
      <p className="font-medium">{message}</p>
      <Link href="/login" className="mt-4 inline-block text-sm text-violet-300 hover:underline">Go to sign in</Link>
    </Card>
  );
}
