import type { Metadata } from "next";
import { boardByToken, publicPayload } from "@/lib/wallboards";
import type { WallPayload } from "@/lib/wallboards-shared";
import { WallClosed, WallLive } from "./wall-live";

export async function generateMetadata(props: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const board = boardByToken((await props.params).token);
  return { title: board?.name ?? "Wallboard", robots: { index: false, follow: false } };
}

/** Public: no sign-in. The long token in the address is the only key. */
export default async function WallPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const board = boardByToken(token);
  if (!board) return <WallClosed />;
  return <WallLive token={token} initial={JSON.parse(publicPayload(board)) as WallPayload} />;
}
