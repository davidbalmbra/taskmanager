import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionConfig } from "motion/react";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { themeForUser } from "@/lib/themes";
import { faviconHref, themeCss } from "@/lib/themes/types";
import { getSetting } from "@/lib/settings";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Everything reads live state (setup, sessions) from SQLite, so never prerender.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const name = getSetting("app.name") || "Taskmanager";
  const theme = themeForUser(await getCurrentUser());
  return {
    // Pages add their own part after the app name: "Acme · Website · Fix footer".
    title: { default: name, template: `${name} · %s` },
    description: "Tasks and projects for the team",
    icons: { icon: { url: faviconHref(theme), type: "image/svg+xml" } },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = themeForUser(await getCurrentUser());
  return (
    <html lang="en" data-theme={theme.id} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <style id="tm-theme" dangerouslySetInnerHTML={{ __html: themeCss(theme) }} />
      </head>
      <body className="min-h-full font-sans">
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </body>
    </html>
  );
}
