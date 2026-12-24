import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { headers } from "next/headers";
import { baseUrl } from "@/lib/base-url";
import { listApiTokens } from "@/lib/api-tokens";
import { MCP_TOOL_SUMMARY } from "@/lib/mcp/server";
import { listThemes, themeForUser, workspaceTheme } from "@/lib/themes";
import { listStatuses } from "@/lib/tasks";
import { listRequestersWithCounts } from "@/lib/requesters";
import { listPersonPages } from "@/lib/request-pages";
import { listVisibleProjects } from "@/lib/access";
import { count } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { SettingsView } from "../settings-view";
import { desc } from "drizzle-orm";
import { emailReady, brand } from "@/lib/email/send";
import { canRetry } from "@/lib/email/retry";
import { parsePrefs } from "@/lib/email/config-types";
import { backupOverview } from "@/lib/backups";
import { renderTemplate, sampleData } from "@/lib/email/templates";

export const metadata = { title: "Settings" };

export default async function SettingsPage(props: PageProps<"/settings/[[...tab]]">) {
  const user = await requireUser();
  const { tab: tabPath } = await props.params;
  const { tab: legacyTab } = await props.searchParams;
  const admin = user.role === "admin";
  const tabs = [...(admin ? ["application"] : []), "appearance", "account", "people", "claude", ...(admin ? ["statuses", "email", "backups"] : [])];
  // The Application tab used to be called Workspace.
  const rename = (t: unknown) => (t === "workspace" ? "application" : t);
  const tab = rename(tabPath?.[0]) as string | undefined;
  // /settings and old ?tab= or /settings/workspace links land on a real tab URL.
  if (!tab || !tabPath || tabPath.length > 1 || !tabs.includes(tab) || tabPath[0] !== tab) {
    const legacy = rename(legacyTab);
    redirect(`/settings/${tab && tabs.includes(tab) ? tab : typeof legacy === "string" && tabs.includes(legacy) ? legacy : tabs[0]}`);
  }
  const me = getDb()
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, theme: schema.users.theme, notifyPrefs: schema.users.notifyPrefs })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .get()!;
  const isAdmin = user.role === "admin";
  const taskCounts = Object.fromEntries(
    getDb().select({ id: schema.tasks.statusId, n: count() }).from(schema.tasks).groupBy(schema.tasks.statusId).all().map((r) => [r.id ?? 0, r.n]),
  );

  const events = getSetting("email.events");
  const ready = emailReady();
  let email = null;
  if (isAdmin) {
    const cfg = getSetting("email.config");
    const b = brand(themeForUser(user));
    const base = b.appUrl || "https://tasks.example.com";
    const samples = sampleData(base, me.name);
    const previewBrand = { ...b, appUrl: base };
    email = {
      config: {
        provider: cfg.provider,
        fromEmail: cfg.fromEmail,
        fromName: cfg.fromName,
        smtp: { host: cfg.smtp.host, port: cfg.smtp.port, secure: cfg.smtp.secure, user: cfg.smtp.user, hasPass: Boolean(cfg.smtp.pass) },
        hasApiKey: Boolean(cfg.apiKey),
      },
      ready,
      maxPerSecond: getSetting("email.maxPerSecond"),
      appUrl: getSetting("app.url"),
      timezone: getSetting("app.timezone"),
      serverTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      digestHour: getSetting("email.digestHour"),
      digestDays: getSetting("email.digestDays"),
      events,
      previews: Object.fromEntries(
        (["assigned", "status", "requester", "comment", "digest", "invite", "reset"] as const).map((id) => {
          const r = renderTemplate(id, samples[id], previewBrand);
          return [id, { subject: r.subject, html: r.html }];
        }),
      ),
      log: getDb()
        .select()
        .from(schema.emailLog)
        .orderBy(desc(schema.emailLog.id))
        .limit(30)
        .all()
        .map((l) => ({
          id: l.id,
          to: l.to,
          subject: l.subject,
          template: l.template,
          status: l.status,
          error: l.error,
          canRetry: canRetry(l),
          createdAt: l.createdAt.toISOString(),
        })),
    };
  }

  // Links to people's request pages show requests from every project, so only admins get them.
  let pages = null;
  if (isAdmin) {
    const config = getSetting("requests.config");
    const projects = listVisibleProjects(user).filter((p) => !p.archived).map((p) => ({ id: p.id, name: p.name }));
    const target = projects.find((p) => p.id === config.projectId);
    pages = {
      baseUrl: baseUrl(await headers()),
      byPerson: listPersonPages(),
      config: { ...config, projectId: target?.id ?? null },
      projects,
      users: getDb().select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(eq(schema.users.active, true)).orderBy(schema.users.name).all(),
      themes: listThemes().map((t) => ({ id: t.id, name: t.name, colors: [t.colors.accent["500"], t.colors.accent2["500"]] as [string, string] })),
      defaultProjectName: target?.name ?? "Requests",
    };
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Settings" subtitle={isAdmin ? "The application, appearance, your account, people and Claude." : "Appearance, your account, people and Claude."} />
      <SettingsView
        initialTab={tab}
        isAdmin={isAdmin}
        appName={getSetting("app.name")}
        me={{ id: me.id, name: me.name, email: me.email, theme: me.theme }}
        themes={listThemes()}
        defaultThemeId={workspaceTheme().id}
        allowUserThemes={getSetting("appearance.allowUserThemes")}
        statuses={isAdmin ? listStatuses() : []}
        taskCounts={taskCounts}
        email={email}
        claude={{
          mcpUrl: `${baseUrl(await headers())}/api/mcp`,
          publicUrl: Boolean(getSetting("app.url")),
          tokens: listApiTokens(user.id).map((t) => ({
            ...t,
            createdAt: t.createdAt.toISOString(),
            lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
            expiresAt: t.expiresAt?.toISOString() ?? null,
            refreshExpiresAt: t.refreshExpiresAt?.toISOString() ?? null,
          })),
          tools: MCP_TOOL_SUMMARY,
        }}
        people={listRequestersWithCounts()}
        backups={isAdmin ? backupOverview() : null}
        pages={pages}
        notify={{ prefs: parsePrefs(me.notifyPrefs), emailOn: ready, events: { assigned: events.assigned, status: events.status, comment: events.comment, digest: events.digest } }}
      />
    </div>
  );
}
