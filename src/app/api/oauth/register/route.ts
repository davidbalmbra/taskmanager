import { registerClient } from "@/lib/oauth";
import { json, preflight } from "@/lib/oauth-http";

export const dynamic = "force-dynamic";

/** RFC 7591 Dynamic Client Registration (public clients only). */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Send JSON." }, 400);
  }
  const r = registerClient(body);
  if ("error" in r) return json({ error: "invalid_redirect_uri", error_description: r.error }, 400);
  return json(
    {
      client_id: r.client.id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: r.client.name,
      redirect_uris: r.client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
  );
}
export const OPTIONS = preflight;
