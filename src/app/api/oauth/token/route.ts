import { exchangeCode, refreshTokens } from "@/lib/oauth";
import { json, preflight } from "@/lib/oauth-http";

export const dynamic = "force-dynamic";

/** Swaps an authorization code, or a refresh token, for new tokens. */
export async function POST(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  let p: URLSearchParams;
  if (type.includes("application/x-www-form-urlencoded")) p = new URLSearchParams(await req.text());
  else if (type.includes("application/json")) p = new URLSearchParams(Object.entries((await req.json().catch(() => ({}))) as Record<string, string>));
  else return json({ error: "invalid_request", error_description: "Use application/x-www-form-urlencoded." }, 400);

  const grant = p.get("grant_type");
  const clientId = p.get("client_id");
  let r;
  if (grant === "authorization_code") {
    if (!clientId || !p.get("code") || !p.get("redirect_uri")) return json({ error: "invalid_request", error_description: "code, client_id and redirect_uri are required." }, 400);
    r = exchangeCode({ code: p.get("code")!, clientId, redirectUri: p.get("redirect_uri")!, verifier: p.get("code_verifier") ?? "" });
  } else if (grant === "refresh_token") {
    if (!p.get("refresh_token")) return json({ error: "invalid_request", error_description: "refresh_token is required." }, 400);
    r = refreshTokens({ refreshToken: p.get("refresh_token")!, clientId });
  } else {
    return json({ error: "unsupported_grant_type" }, 400);
  }
  return "error" in r ? json(r, 400) : json(r);
}
export const OPTIONS = preflight;
