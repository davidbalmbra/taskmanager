import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { Aurora } from "@/components/motion";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

/** Only same-site paths, so a crafted link can't bounce people to another site. */
function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
}

export default async function LoginPage(props: PageProps<"/login">) {
  if (!isSetupComplete()) redirect("/setup");
  const next = safeNext((await props.searchParams).next);
  if (await getCurrentUser()) redirect(next ?? "/dashboard");
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <LoginForm appName={getSetting("app.name")} next={next} />
    </main>
  );
}
