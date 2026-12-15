import { Mail } from "lucide-react";
import { Section } from "./section";

export function EmailPanel() {
  return (
    <Section title="Email" text="Send task notifications through a provider such as SMTP, Resend or Postmark.">
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 p-6 text-sm text-zinc-400">
        <Mail size={18} className="text-violet-300" />
        Email setup and templates arrive in step 3.
      </div>
    </Section>
  );
}
