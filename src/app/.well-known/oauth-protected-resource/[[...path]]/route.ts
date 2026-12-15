import { baseUrl } from "@/lib/base-url";
import { SCOPES } from "@/lib/oauth";
import { json, preflight } from "@/lib/oauth-http";

export const dynamic = "force-dynamic";

/** RFC 9728: tells Claude where to sign in for the MCP server. */
export function GET(req: Request) {
  const base = baseUrl(req);
  return json({
    resource: `${base}/api/mcp`,
    authorization_servers: [base],
    scopes_supported: [SCOPES.read, SCOPES.write],
    bearer_methods_supported: ["header"],
    resource_name: "Taskmanager MCP",
  });
}
export const OPTIONS = preflight;
