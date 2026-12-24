import { sessionToken, userForSessionToken } from "@/lib/auth";
import { canSeeProject } from "@/lib/access";
import { bus, type LiveEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream of changes the signed-in user is allowed to see.
 * The browser keeps one open per tab and refreshes the page when something changes.
 */
export async function GET(request: Request) {
  const token = await sessionToken();
  if (!token || !userForSessionToken(token)) return new Response("Unauthorized", { status: 401 });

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
      const close = () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      };
      const onEvent = (e: LiveEvent) => {
        // The session and role are re-read for every event, so signing someone out,
        // disabling them or changing their role takes effect on open tabs straight away.
        const user = userForSessionToken(token);
        if (!user) return close();
        if (e.scope === "user" && e.userId !== user.id) return;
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
