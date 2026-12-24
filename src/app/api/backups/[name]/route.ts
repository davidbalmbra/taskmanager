import fs from "node:fs";
import { Readable } from "node:stream";
import { getCurrentUser } from "@/lib/auth";
import { backupPath } from "@/lib/backups";

/** Downloads one backup file. Admins only: a backup holds the whole database. */
export async function GET(_: Request, ctx: RouteContext<"/api/backups/[name]">) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return new Response("Not found", { status: 404 });
  const { name } = await ctx.params;
  const file = backupPath(name);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Length": String(fs.statSync(file).size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
