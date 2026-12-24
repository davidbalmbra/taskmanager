import type { Metadata } from "next";
import { LinkIcon } from "lucide-react";
import { getSetting } from "@/lib/settings";
import { findTheme, workspaceTheme } from "@/lib/themes";
import { faviconHref, themeCss } from "@/lib/themes/types";
import { markViewed, personForPage, requestPageData } from "@/lib/request-pages";
import { Aurora } from "@/components/motion";
import { RequestPage } from "@/components/requests/request-page";
import { Card } from "@/components/ui";

const themeOf = (person: ReturnType<typeof personForPage>) => findTheme(person?.pageTheme) ?? workspaceTheme();

export async function generateMetadata(props: PageProps<"/r/[token]">): Promise<Metadata> {
  const person = personForPage((await props.params).token);
  return {
    title: person ? `${person.name.split(" ")[0]}'s requests` : "Link not valid",
    // The address is the key, so keep it out of search engines and away from other sites.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    icons: { icon: { url: faviconHref(themeOf(person)), type: "image/svg+xml" } },
  };
}

/** One person's own page. Anyone with the link can open it; no account needed. */
export default async function PersonRequestsPage(props: PageProps<"/r/[token]">) {
  const { token } = await props.params;
  const person = personForPage(token);
  if (person) markViewed(person);
  return (
    <>
      {/* Comes after the root layout's theme, so this page's own theme wins. */}
      <style dangerouslySetInnerHTML={{ __html: themeCss(themeOf(person)) }} />
      <Aurora />
      {person ? (
        <RequestPage token={token} appName={getSetting("app.name")} data={requestPageData(person)} />
      ) : (
        <main className="flex min-h-screen items-center justify-center p-6">
          <Card className="w-full max-w-sm p-8 text-center">
            <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400"><LinkIcon size={20} /></span>
            <p className="font-medium">This link isn&apos;t valid any more.</p>
            <p className="mt-2 text-sm text-zinc-400">Ask the person who gave it to you for a new one.</p>
          </Card>
        </main>
      )}
    </>
  );
}
