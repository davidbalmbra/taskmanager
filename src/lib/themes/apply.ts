"use client";

import { faviconHref, themeCss, type Theme } from "./types";

/**
 * Swap the live theme in the browser straight away, with a circular reveal from
 * the click point where the browser supports View Transitions.
 */
export function applyThemeInstantly(theme: Theme, origin?: { x: number; y: number }) {
  const el = document.getElementById("tm-theme");
  if (!el) return;
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach((l) => (l.href = faviconHref(theme)));
  const swap = () => {
    el.textContent = themeCss(theme);
    document.documentElement.dataset.theme = theme.id;
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!doc.startViewTransition || reduce) return swap();
  const root = document.documentElement;
  root.style.setProperty("--tm-reveal-x", `${origin?.x ?? window.innerWidth / 2}px`);
  root.style.setProperty("--tm-reveal-y", `${origin?.y ?? window.innerHeight / 2}px`);
  doc.startViewTransition(swap);
}
