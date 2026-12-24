import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { baseUrl } from "@/lib/base-url";
import { isUuid } from "@/lib/ids";
import { listStatuses } from "@/lib/tasks";
import { listThemes } from "@/lib/themes";
import { getBoard, previewPayload, projectChoices } from "@/lib/wallboards";
import { BoardEditor } from "./board-editor";

export async function generateMetadata(props: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requireAdmin();
  const { id } = await props.params;
  return { title: (isUuid(id) && getBoard(id)?.name) || "Wallboard" };
}

export default async function WallboardPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  await requireAdmin();
  const { id } = await props.params;
  const board = isUuid(id) ? getBoard(id) : null;
  if (!board) notFound();
  return (
    <BoardEditor
      key={board.id}
      board={{ id: board.id, name: board.name, enabled: board.enabled, config: board.config }}
      base={baseUrl(await headers())}
      token={board.token}
      justMade={(await props.searchParams).new === "1"}
      initial={previewPayload(board.name, board.config)}
      projects={projectChoices()}
      statuses={listStatuses().map(({ id, name }) => ({ id, name }))}
      themes={listThemes().map((t) => ({ id: t.id, name: t.name, swatch: [t.colors.neutral["950"], t.colors.accent["500"], t.colors.accent2["500"]] }))}
    />
  );
}
