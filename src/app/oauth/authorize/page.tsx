import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, isSetupComplete } from "@/lib/settings";
import { getClient, redirectAllowed, scopeFromString } from "@/lib/oauth";
import { baseUrl } from "@/lib/base-url";
import { Aurora } from "@/components/motion";
import { ConsentForm } from "./consent-form";

export const metadata = { title: "Connect an app" };

export type AuthorizeParams = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string | null;
  scope: string | null;
};

function one(v: string | string[] | undefined) {
  return typeof v === "string" ? v : null;
}

/** Sends an OAuth error back to the app, as the spec asks once the redirect URI is trusted. */
function errorRedirect(redirectUri: string, state: string | null, iss: string, error: string, description: string): never {
  const u = new URL(redirectUri);
  u.searchParams.set("error", error);
  u.searchParams.set("error_description", description);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", iss);
  redirect(u.toString());
}

export default async function AuthorizePage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isSetupComplete()) redirect("/setup");
  const sp = await props.searchParams;
  const iss = baseUrl(await headers());
  const clientId = one(sp.client_id);
  const redirectUri = one(sp.redirect_uri);
  const client = getClient(clientId);

  // Never redirect to a URI we can't vouch for: show the problem here instead.
  if (!client || !redirectUri || !redirectAllowed(client, redirectUri)) {
    return (
      <main className="relative flex min-h-screen items-center justify-center p-6">
        <Aurora />
        <div className="relative max-w-sm text-center">
          <h1 className="text-xl font-semibold">This connection link isn&apos;t valid</h1>
          <p className="mt-2 text-sm text-zinc-400">The app that sent you here isn&apos;t registered, or its return address doesn&apos;t match. Start the connection again from the app.</p>
        </div>
      </main>
    );
  }
  const state = one(sp.state);
  if (one(sp.response_type) !== "code") errorRedirect(redirectUri, state, iss, "unsupported_response_type", "Only response_type=code is supported.");
  const codeChallenge = one(sp.code_challenge);
  if (!codeChallenge || one(sp.code_challenge_method) !== "S256") errorRedirect(redirectUri, state, iss, "invalid_request", "PKCE with S256 is required.");

  const user = await getCurrentUser();
  if (!user) {
    const here = `/oauth/authorize?${new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))).toString()}`;
    redirect(`/login?next=${encodeURIComponent(here)}`);
  }

  const params: AuthorizeParams = { clientId: client.id, redirectUri, codeChallenge, state, scope: one(sp.scope) };
  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <ConsentForm
        appName={getSetting("app.name")}
        clientName={client.name}
        redirectHost={new URL(redirectUri).host}
        user={{ name: user.name, email: user.email }}
        defaultScope={scopeFromString(params.scope)}
        params={params}
      />
    </main>
  );
}
