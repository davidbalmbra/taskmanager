import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { Aurora } from "@/components/motion";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (!isSetupComplete()) redirect("/setup");
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <LoginForm appName={getSetting("app.name")} />
    </main>
  );
}
