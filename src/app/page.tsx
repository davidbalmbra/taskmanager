import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isSetupComplete } from "@/lib/settings";

export default async function Home() {
  if (!isSetupComplete()) redirect("/setup");
  redirect((await getCurrentUser()) ? "/dashboard" : "/login");
}
