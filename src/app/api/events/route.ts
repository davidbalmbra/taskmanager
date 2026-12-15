import { getCurrentUser } from "@/lib/auth";
import { canSeeProject } from "@/lib/access";
import { bus, type LiveEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream of changes the signed-in user is allowed to see.
 * The browser keeps one open per tab and refreshes the page when something changes.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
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
      const onEvent = (e: LiveEvent) => {
        // Permission is checked per event, so losing access to a project stops its updates.
        if (e.scope === "project" && (!e.projectId || !canSeeProject(user, e.projectId))) return;
        send(`data: ${JSON.stringify(e)}\n\n`);
      };
      bus.on("event", onEvent);
      // Comments keep proxies from closing an idle connection.
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        bus.off("event", onEvent);
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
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
