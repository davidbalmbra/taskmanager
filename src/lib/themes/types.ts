import { z } from "zod";

const hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Colours must be hex, like #1a2b3c");
const NEUTRAL_STOPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] as const;

/**
 * A theme is plain data, so new ones can be installed as JSON from Settings.
 *
 * Neutral stops are semantic: 50 is the strongest text and 950 is the page
 * background, for light themes too. Accent 300/400 are used for accent text and
 * icons, 500/600 for fills and gradients.
 */
export const themeSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id must be lowercase-with-dashes").max(48),
  name: z.string().trim().min(1).max(48),
  description: z.string().max(200).default(""),
  author: z.string().max(80).default(""),
  mode: z.enum(["dark", "light"]),
  colors: z.object({
    neutral: z.object(Object.fromEntries(NEUTRAL_STOPS.map((s) => [s, hex])) as Record<(typeof NEUTRAL_STOPS)[number], typeof hex>),
    ink: hex,
    onAccent: hex,
    accent: z.object({ "300": hex, "400": hex, "500": hex, "600": hex }),
    accent2: z.object({ "300": hex, "400": hex, "500": hex }),
    aurora: z.tuple([hex, hex, hex]),
    danger: hex.optional(),
  }),
});

export type Theme = z.infer<typeof themeSchema>;
export type ThemeWithSource = Theme & { builtIn: boolean };
export { NEUTRAL_STOPS };

/** CSS that applies a theme by overriding Tailwind's colour variables. */
export function themeCss(t: Theme) {
  const c = t.colors;
  const vars: string[] = [
    ...NEUTRAL_STOPS.map((s) => `--color-zinc-${s}:${c.neutral[s]}`),
    `--color-white:${c.ink}`,
    `--color-on-accent:${c.onAccent}`,
    ...(["300", "400", "500", "600"] as const).map((s) => `--color-violet-${s}:${c.accent[s]}`),
    ...(["300", "400", "500"] as const).map((s) => `--color-fuchsia-${s}:${c.accent2[s]}`),
    `--tm-aurora-1:${c.aurora[0]}`,
    `--tm-aurora-2:${c.aurora[1]}`,
    `--tm-aurora-3:${c.aurora[2]}`,
    `color-scheme:${t.mode}`,
  ];
  if (c.danger) vars.push(`--color-red-300:${c.danger}`);
  return `:root{${vars.join(";")}}`;
}

/** The favicon URL for a theme. The version changes when its colours do, so browsers refetch. */
export function faviconHref(t: Theme) {
  const key = [t.colors.accent["500"], t.colors.accent2["500"], t.colors.onAccent].join("");
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return `/favicon/${t.id}?v=${(h >>> 0).toString(36)}`;
}

/** The app mark (a ticked square on the theme's accent gradient) as an SVG favicon. */
export function faviconSvg(t: Theme) {
  const c = t.colors;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.accent["500"]}"/><stop offset="1" stop-color="${c.accent2["500"]}"/></linearGradient></defs>
<rect width="64" height="64" rx="16" fill="url(#g)"/>
<g transform="translate(12 12) scale(1.6667)" fill="none" stroke="${c.onAccent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
<path d="M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344"/><path d="m9 11 3 3L22 4"/>
</g></svg>`;
}
