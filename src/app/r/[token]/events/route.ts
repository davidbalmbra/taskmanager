import { bus, type LiveEvent } from "@/lib/realtime";
import { personForPage, projectIdsOf } from "@/lib/request-pages";

export const dynamic = "force-dynamic";

/** Open streams per person, so a leaked link can't pile up connections. */
const open = new Map<string, number>();
const MAX_STREAMS = 20;

/**
 * Tells an open request page that something changed. It carries no details: the page
 * reloads its own data, which is limited to what that person may see.
 */
export async function GET(request: Request, ctx: RouteContext<"/r/[token]/events">) {
  const { token } = await ctx.params;
  const person = personForPage(token);
  if (!person) return new Response("Not found", { status: 404 });
  if ((open.get(person.id) ?? 0) >= MAX_STREAMS) return new Response("Too many open pages", { status: 429 });

  const encoder = new TextEncoder();
  // Projects seen since connecting stay in, so removing their last task there still counts as a change.
  const projects = new Set(projectIdsOf(person.id));
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const close = () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      };
      const onEvent = (e: LiveEvent) => {
        if (e.scope === "user") return; // someone's notification bell
        // Re-checked every time, so switching a page off or changing its link takes effect at once.
        if (!personForPage(token)) return close();
        if (e.scope === "project") {
          for (const id of projectIdsOf(person.id)) projects.add(id);
          if (!e.projectId || !projects.has(e.projectId)) return;
        }
        send("data: changed\n\n");
      };
      bus.on("event", onEvent);
      open.set(person.id, (open.get(person.id) ?? 0) + 1);
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      let cleaned = false;
      cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(ping);
        bus.off("event", onEvent);
        const left = (open.get(person.id) ?? 1) - 1;
        if (left > 0) open.set(person.id, left);
        else open.delete(person.id);
      };
      request.signal.addEventListener("abort", close);
      send("retry: 3000\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
