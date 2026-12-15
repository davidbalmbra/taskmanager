import { createMcpHandler } from "@modelcontextprotocol/server";
import { userFromApiToken, type TokenUser } from "@/lib/api-tokens";
import { buildMcpServer } from "@/lib/mcp/server";
import { baseUrl } from "@/lib/base-url";
import { CORS, preflight } from "@/lib/oauth-http";

/**
 * The MCP endpoint (Streamable HTTP). Claude connects here either through the
 * OAuth sign-in (claude.ai, Desktop, mobile, Claude Code) or with a personal
 * API token sent as a Bearer token. Serves the 2026-07-28 stateless protocol and
 * 2025-era clients.
 */
export const dynamic = "force-dynamic";

const handler = createMcpHandler(({ authInfo, requestInfo }) => {
  const user = authInfo?.extra?.user as TokenUser;
  return buildMcpServer({ user, base: baseUrl(requestInfo) });
});

function unauthorized(req: Request) {
  const meta = `${baseUrl(req)}/.well-known/oauth-protected-resource/api/mcp`;
  return new Response(JSON.stringify({ error: "invalid_token", error_description: "Sign in to connect, or send a personal API token as 'Authorization: Bearer tm_…'." }), {
    status: 401,
    headers: { "Content-Type": "application/json", ...CORS, "WWW-Authenticate": `Bearer resource_metadata="${meta}"` },
  });
}

async function serve(req: Request) {
  const user = userFromApiToken(req.headers.get("authorization"));
  if (!user) return unauthorized(req);
  const res = await handler.fetch(req, {
    authInfo: { token: "", clientId: `token-${user.tokenId}`, scopes: [user.scope], extra: { user } },
  });
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

export const POST = serve;
export const GET = serve;
export const DELETE = serve;
export const OPTIONS = preflight;
