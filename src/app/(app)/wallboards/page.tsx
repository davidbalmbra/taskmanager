import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { baseUrl } from "@/lib/base-url";
import { listBoards, previewPayload, screensOpen } from "@/lib/wallboards";
import { BoardList } from "./board-list";

export const metadata = { title: "Wallboards" };

export default async function WallboardsPage() {
  await requireAdmin();
  const base = baseUrl(await headers());
  const boards = listBoards().map((b) => ({
    id: b.id, name: b.name, enabled: b.enabled, url: `${base}/wall/${b.token}`, screens: screensOpen(b.id), pages: b.config.pages.length,
    payload: previewPayload(b.name, b.config),
  }));
  return <BoardList boards={boards} />;
}
