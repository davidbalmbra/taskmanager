# Themes

Themes are plain JSON, so new ones can be installed from **Settings → Appearance → Install a theme**
without rebuilding the app. Installed themes are stored in the SQLite database.

The easiest start is to download a built-in theme (the download button on its card),
change the `id`, `name` and colours, then install it.

```json
{
  "id": "my-theme",
  "name": "My theme",
  "description": "Optional, shown on the card",
  "author": "You",
  "mode": "dark",
  "colors": {
    "neutral": {
      "50": "#fafafa", "100": "#f4f4f5", "200": "#e4e4e7", "300": "#d4d4d8",
      "400": "#a1a1aa", "500": "#71717a", "600": "#52525b", "700": "#3f3f46",
      "800": "#27272a", "900": "#18181b", "950": "#09090b"
    },
    "ink": "#ffffff",
    "onAccent": "#ffffff",
    "accent": { "300": "#c4b5fd", "400": "#a78bfa", "500": "#8b5cf6", "600": "#7c3aed" },
    "accent2": { "300": "#f0abfc", "400": "#e879f9", "500": "#d946ef" },
    "aurora": ["#7c3aed", "#d946ef", "#06b6d4"],
    "danger": "#dc2626"
  }
}
```

| Field | Meaning |
| --- | --- |
| `id` | Unique, lowercase-with-dashes. Installing the same id again updates the theme. |
| `mode` | `dark` or `light`. Sets the browser's colour scheme (scrollbars, form controls). |
| `neutral` | Greys, by role: `50` is the strongest text and `950` is the page background. For a light theme, `50` is dark and `950` is light. |
| `ink` | Main text and the base for translucent borders and card fills. |
| `onAccent` | Text and icons drawn on accent gradients (buttons, logo). |
| `accent` | Main accent. `300`/`400` are used for accent text and icons, `500`/`600` for fills. |
| `accent2` | Second accent, used at the end of gradients. |
| `aurora` | Three colours for the glowing background on the sign-in and setup screens. |
| `danger` | Optional. Error text colour; set it for light themes so errors stay readable. |

Under the hood a theme overrides Tailwind's colour variables (`zinc` for neutrals, `violet`
and `fuchsia` for accents, `white` for ink), so every screen follows it automatically.
Built-in themes live in `src/lib/themes/builtin.ts`.
