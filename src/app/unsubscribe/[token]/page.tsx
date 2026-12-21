import { getSetting } from "@/lib/settings";
import { findByUnsubscribeToken } from "@/lib/requesters";
import { Aurora } from "@/components/motion";
import { UnsubscribeCard } from "@/components/unsubscribe-card";
import { Card } from "@/components/ui";

export const metadata = { title: "Unsubscribe" };

export default async function UnsubscribePage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const person = findByUnsubscribeToken(token);
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      {person ? (
        <UnsubscribeCard token={token} appName={getSetting("app.name")} name={person.name} email={person.email} unsubscribed={!!person.unsubscribedAt} />
      ) : (
        <Card className="w-full max-w-sm p-8 text-center">
          <p className="font-medium">This unsubscribe link isn&apos;t valid any more.</p>
          <p className="mt-2 text-sm text-zinc-400">If you keep getting emails, reply to one and ask to be taken off.</p>
        </Card>
      )}
    </main>
  );
}
