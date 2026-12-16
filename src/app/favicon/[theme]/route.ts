import { findTheme, workspaceTheme } from "@/lib/themes";
import { faviconSvg } from "@/lib/themes/types";

/** The favicon in a theme's colours. Public, so the sign-in page has one too. */
export async function GET(_req: Request, ctx: { params: Promise<{ theme: string }> }) {
  const { theme } = await ctx.params;
  const t = findTheme(theme) ?? workspaceTheme();
  return new Response(faviconSvg(t), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
}
