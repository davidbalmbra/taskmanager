import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionConfig } from "motion/react";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { themeForUser } from "@/lib/themes";
import { themeCss } from "@/lib/themes/types";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Everything reads live state (setup, sessions) from SQLite, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Taskmanager",
  description: "Tasks and projects for the team",
};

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
