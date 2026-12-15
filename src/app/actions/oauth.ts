"use server";

import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { createAuthCode, getClient, redirectAllowed } from "@/lib/oauth";
import { baseUrl } from "@/lib/base-url";
import type { TokenScope } from "@/lib/api-tokens";
import type { AuthorizeParams } from "@/app/oauth/authorize/page";

/** The person approved (or declined) an app on the connect screen. Returns where to send the browser. */
export async function decideAuthorizeAction(params: AuthorizeParams, decision: { allow: boolean; scope: TokenScope }): Promise<{ url?: string; error?: string }> {
  const me = await requireUser();
  const client = getClient(params.clientId);
  if (!client || !redirectAllowed(client, params.redirectUri) || !params.codeChallenge) return { error: "This connection request isn't valid any more. Start again from the app." };
  const u = new URL(params.redirectUri);
  if (decision.allow) {
    const code = createAuthCode({ clientId: client.id, userId: me.id, redirectUri: params.redirectUri, codeChallenge: params.codeChallenge, scope: decision.scope === "read" ? "read" : "write" });
    u.searchParams.set("code", code);
  } else {
    u.searchParams.set("error", "access_denied");
    u.searchParams.set("error_description", "The person declined access.");
  }
  if (params.state) u.searchParams.set("state", params.state);
  u.searchParams.set("iss", baseUrl(await headers()));
  return { url: u.toString() };
}
