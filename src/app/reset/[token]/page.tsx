import { getSetting } from "@/lib/settings";
import { findLink } from "@/lib/invites";
import { Aurora } from "@/components/motion";
import { LinkProblem } from "@/components/link-problem";
import { SetPasswordForm } from "@/components/set-password-form";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage(props: PageProps<"/reset/[token]">) {
  const { token } = await props.params;
  const found = findLink(token, "reset");
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      {!found.row ? (
        <LinkProblem message={found.error} />
      ) : (
        <SetPasswordForm mode="reset" token={token} appName={getSetting("app.name")} email={found.row.email} />
      )}
    </main>
  );
}
