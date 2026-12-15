import { redirect } from "next/navigation";
import { isSetupComplete } from "@/lib/settings";
import { Aurora } from "@/components/motion";
import { SetupWizard } from "./setup-wizard";

export const metadata = { title: "Welcome · Setup" };

export default function SetupPage() {
  if (isSetupComplete()) redirect("/login");
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <SetupWizard />
    </main>
  );
}
