"use client";

import { useEffect } from "react";
import { rememberTheme } from "@/lib/themes/apply";

/** Keeps the browser's theme cookie in step with the signed-in person's theme. */
export function ThemeMemory({ themeId }: { themeId: string }) {
  useEffect(() => rememberTheme(themeId), [themeId]);
  return null;
}
