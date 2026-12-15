import "server-only";
import { getSetting } from "./settings";

/** The site's public address: the App URL from Settings, else the address this request came in on. */
export function baseUrl(req?: Request | Headers) {
  const configured = getSetting("app.url").replace(/\/+$/, "");
  if (configured) return configured;
  if (!req) return "";
  const h = req instanceof Headers ? req : req.headers;
  const url = req instanceof Request ? new URL(req.url) : null;
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || url?.protocol.replace(":", "") || "http";
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host") || url?.host || "localhost";
  return `${proto}://${host}`;
}
