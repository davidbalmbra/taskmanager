# Connecting Claude

Taskmanager has a built-in MCP server, so Claude can read and manage tasks for you,
for example: “Audit example.com, then add what's outstanding to the Website project.”

Claude always acts as the person who connected it. It sees only the projects that
person can see, plus their personal list.

## Server URL

`https://<your-taskmanager>/api/mcp`

The URL is also shown in **Settings › Claude & API**, with a copy button.

Set the **App URL** in **Settings › Email** so this URL and the links in Claude's answers use your
public address.

## Claude app (web, desktop, mobile)

1. In Claude, open **Settings › Connectors** and choose **Add custom connector**.
2. Paste the server URL, click **Add**, then click **Connect**.
3. Sign in to Taskmanager if asked. Choose **Read and make changes** or **Read only**, then click **Allow**.

Claude's servers make these calls, so Taskmanager must be reachable from the internet over HTTPS.

## Claude Code

```sh
claude mcp add --transport http taskmanager https://<your-taskmanager>/api/mcp
```

Then run `/mcp` inside Claude Code to sign in. This also works on a local network.

To use a personal token instead of signing in:

```sh
claude mcp add --transport http taskmanager https://<your-taskmanager>/api/mcp \
  --header "Authorization: Bearer tm_…"
```

## Tools

| Tool | What it does |
| --- | --- |
| `whoami` | Who the connection acts as, and today's date |
| `list_projects` | Your projects, with members and open task counts |
| `list_statuses` | The workspace statuses |
| `list_tasks` | Tasks in a project. Filters: status, assignee, search, include done |
| `list_my_tasks` | Your open tasks across all projects, plus your personal list |
| `get_task` | One task, with its subtasks, comments and attachment names |
| `create_tasks` | Adds 1 to 50 tasks to a project in one go |
| `update_task` | Changes title, description, status, priority, start date, due date or assignees |
| `add_comment` | Comments on a task |

You can name a project by its name (for example `Website`) or its id. Use `personal` for your own list.
You can name a person as `me`, by name or by email.

Changes made through Claude work like changes in the app: they're logged in the activity feed,
they show up live for everyone viewing the project, and they send the usual emails.

## How access works

**Signing in (OAuth 2.1)**
- Claude registers itself automatically through Dynamic Client Registration.
- Sign-in uses PKCE (S256).
- An access token lasts 1 hour. Its refresh token lasts 90 days and is replaced each time it's used.

**Personal API tokens** are made in **Settings › Claude & API**.
- A token is shown only once.
- You can set it to expire after 30, 90 or 365 days, or never.
- It can be read-only.

**Storage and revoking**
- Only SHA-256 hashes of tokens are stored.
- To stop a connection at once, use **Disconnect** (for a connected app) or **Revoke** (for a token).
- Disabling a user stops all their connections.

**Protocol versions:** the server speaks MCP 2026-07-28 (stateless) and the 2025 versions.
