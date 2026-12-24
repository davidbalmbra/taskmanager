import { bus, type LiveEvent } from "@/lib/realtime";
import { boardByToken, boardProjectIds, forgetPayload, MAX_SCREENS, screenOpened, screensOpen } from "@/lib/wallboards";

export const dynamic = "force-dynamic";

/**
 * Tells a public wallboard when to fetch again. It only ever says "changed": the details of an
 * event (who, what, which project) never go to a screen that isn't signed in.
 */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const board = boardByToken(token);
  if (!board) return new Response("Not found", { status: 404 });
  if (screensOpen(board.id) >= MAX_SCREENS) return new Response("Too many screens", { status: 429 });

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
      const changed = () => send("data: changed\n\n");
      const onEvent = (e: LiveEvent) => {
        if (e.scope === "user") return; // someone's own notifications
        // Re-read for every event, so switching the board off or replacing its link closes open screens.
        const now = boardByToken(token);
        if (!now) return close();
        if (e.scope === "project" && (!e.projectId || !boardProjectIds(now.config).has(e.projectId))) return;
        forgetPayload(now.id);
        changed();
      };
      const onBoard = (id: string) => {
        if (id !== board.id) return;
        changed();
        if (!boardByToken(token)) close();
      };
      const left = screenOpened(board.id);
      bus.on("event", onEvent);
      bus.on("wallboard", onBoard);
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        bus.off("event", onEvent);
        bus.off("wallboard", onBoard);
        left();
      };
      request.signal.addEventListener("abort", close);
      send("retry: 5000\n\n");
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
