import fs from "node:fs";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { isUuid } from "@/lib/ids";
import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { getTaskForUser } from "@/lib/tasks";
import { uploadPath } from "@/lib/storage";

// Types browsers may show inline. Everything else downloads, so an uploaded
// HTML or SVG file can never run script on this site.
const INLINE = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "text/plain"]);

export async function GET(request: Request, ctx: RouteContext<"/api/attachments/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const a = getDb().select().from(schema.attachments).where(eq(schema.attachments.id, id)).get();
  if (!a || !getTaskForUser(user, a.taskId)) return new Response("Not found", { status: 404 });

  const file = uploadPath(a.storedName);
  let size: number;
  try {
    size = fs.statSync(file).size;
  } catch {
    return new Response("File missing", { status: 404 });
  }
  const download = new URL(request.url).searchParams.has("download") || !INLINE.has(a.mimeType);
  const encoded = encodeURIComponent(a.fileName);
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": INLINE.has(a.mimeType) ? a.mimeType : "application/octet-stream",
      "Content-Length": String(size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encoded}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
