# Taskmanager

A self-hosted task manager for small teams. It runs as one Docker container, keeps everything in a
single folder on your own machine, and needs no other services: no database server, no Redis, no cloud account.

![The dashboard: totals, your tasks sorted by due date, and your projects](docs/images/dashboard.jpg)

- **Four ways to see your work**: list, Kanban board, calendar and Gantt-style timeline.
- **Live for everyone**: changes appear on other people's screens straight away, without a refresh.
- **Requests from outside the team**: give anyone a private page where they can ask for work and follow it, with no account.
- **Reports and wallboards**: charts for each project and person, and full-screen dashboards for an office TV.
- **Works with Claude**: a built-in MCP server lets Claude read, create and update your tasks.
- **Looks after itself**: nightly backups you can restore in a click, and database updates that run on their own.
- **18 themes and a lot of animation**: and it respects your device's “reduce motion” setting.

## Contents

- [Quick start](#quick-start)
- [Features](#features)
- [Installation](#installation)
- [Setting up your workspace](#setting-up-your-workspace)
- [Configuration](#configuration)
- [Running it on the internet](#running-it-on-the-internet)
- [Backups and moving servers](#backups-and-moving-servers)
- [Updating](#updating)
- [Connecting Claude and other tools](#connecting-claude-and-other-tools)
- [Keyboard and mouse shortcuts](#keyboard-and-mouse-shortcuts)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License](#license)

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Docker Compose, and Git.

```bash
git clone https://github.com/davidbalmbra/taskmanager.git
cd taskmanager
docker compose up -d --build
```

Open <http://localhost:26548>, or `http://your-server:26548` from another machine. A short setup wizard
asks for a workspace name and creates your admin account. That's it.

> [!IMPORTANT]
> Whoever opens a new install first becomes its admin, so finish the wizard before you make the app
> reachable from the internet.

## Features

### Projects

- Each project has a name, description, one of 11 colours and an icon from a searchable set of over 2,000.
- People only see the projects they belong to. Workspace admins see every shared project.
- A project member can be made a **project admin**, who can edit the project and manage its members.
- Finished with a project? **Archive** it to hide it and keep its history. An admin can restore it later. Only archived
  projects can be deleted, and you have to type the project's name to confirm.
- The sidebar shows how many open tasks each project has.

### Tasks

![A task open in the side panel, with its fields, description and subtasks](docs/images/task.jpg)

- **Fields:** status, priority (low, medium, high, urgent), start date, due date, any number of assignees,
  description, and who requested it.
- **Subtasks:** a tick-list inside each task that you can rename and drag into order, with a progress ring in every view.
- **Comments:** edit or delete your own at any time.
- **Attachments:** drag files in, choose them, or paste a screenshot straight from the clipboard. You can paste onto the task list,
  a new task, an open task or a comment. Each upload can be up to 50 MB.
- **Image viewer:** images open full screen, and the arrow keys move between them.
- **History:** every task records who changed what, and when.
- **Quick add:** type a title under any status and press Enter. The box clears, ready for the next one.
- **Quick edits:** change status, priority and assignees from the list without opening the task.
- **Bulk edits:** tick several tasks to change their status, assignees, priority or due date, or to complete or delete them, all at once.
- **Search and filters:** filter by assignee or priority, and hide finished tasks. Your filters are remembered for each project.

### Four views of the same tasks

The view you pick is remembered for each project.

| List | Board |
| --- | --- |
| ![Tasks grouped by status](docs/images/list.jpg) | ![A Kanban board with one column per status](docs/images/board.jpg) |
| Grouped by status, with quick edits and bulk selection. | A Kanban board with one column per status. Drag cards between columns. |

| Calendar | Timeline |
| --- | --- |
| ![Tasks on a month calendar](docs/images/calendar.jpg) | ![A Gantt-style chart of tasks](docs/images/timeline.jpg) |
| Month or week. Drag a task to another day to reschedule it, or hold it over an arrow to change month. | A Gantt-style chart. Drag a bar to move a task, or drag its end to change one date. Zoom by days, weeks or months, and group by status or person. |

### Statuses you define

New workspaces start with *To do*, *In progress*, *In review* and *Done*. Admins can rename, recolour, reorder, add and
delete statuses, choose which ones count as done, and choose where new tasks start. Deleting a status asks where to move its tasks.

### Repeating tasks and templates

- **Repeating tasks** are created on the weekdays you choose, between a start date and an optional end date. You can pause them.
- Turn on **wait until done** and no new copy is made while the last one is still open. The open one is flagged as late.
- **Templates** save a title, description, status, priority, assignees and a due date such as “3 days after it's created”.
  Any task can be saved as a template.

### Personal tasks

Everyone has a private list for their own to-dos. Nobody else can see it in the app, including admins.

### Dashboard

Your open tasks from every project sorted by due date and then priority, workspace totals, progress for each project, a 14-day
chart, a heatmap of completed tasks, and a feed of recent activity.

### Requests from people outside the team

![A request page: a box for new requests, progress for each one and recent updates](docs/images/request-page.jpg)

Add clients or colleagues under **Settings › People**. They don't need an account.

- Set anyone as a task's **Requested by**, and they can be emailed when it reaches a status you choose. Every such email has an unsubscribe link.
- Each person gets a **private page**, opened with a long secret link. There they can send requests with details, urgency, a due date and
  up to 5 files (10 MB each), and watch each one's progress live.
- The page never shows your team's comments, names, project names or your own task descriptions.
- Admins choose which project new requests go to and who they're assigned to. They can set a welcome message and theme for each
  person, replace a link, or switch a page off.
- Each person can send up to 20 requests an hour, in case a link gets into the wrong hands.

### Notifications

![The notification panel open beside the dashboard](docs/images/notifications.jpg)

**In the app**, a bell collects assignments, comments, files, status changes, new requests, due-date reminders and project
changes. It works without email, and each person chooses what they hear about.

**By email**, people can get:

- a message when they're assigned a task, or when a task they're on changes status or gets a comment
- a **daily digest** of their open tasks, with missed repeating tasks first, then overdue and soonest

Email also carries invitations, password resets and updates to requesters. Admins can preview every template, choose the
digest's days and time, limit how many emails go out each second, and retry failed ones from a log that explains
what went wrong. Emails use each person's own theme, and nobody is emailed about their own changes.

### Reports

| Overview | People |
| --- | --- |
| ![Totals, created versus completed, and status charts](docs/images/reports.jpg) | ![One person's totals, streak and activity chart](docs/images/person-report.jpg) |

- **Overview:** created and completed tasks, open tasks over time, typical time to finish, how much was finished on time, workload per person, and
  progress per project.
- **People:** a detailed report for each person, with completed tasks, active days, streaks, a six-month heatmap, comments,
  time to finish, who they work with and a full activity feed.
- Choose the last 7, 30 or 90 days and one project or all of them, and export to **CSV**.
- Admins can open everyone's report. Members can open only their own.

### Wallboards for a TV

![A wallboard with totals, charts, live activity and a scrolling ticker](docs/images/wallboard.jpg)

Admins can design full-screen dashboards and open them on any TV or tablet through a public link, with no sign-in.

- **14 widgets:** big number, goal, trend, breakdown, projects, leaderboard, workload, task list, live activity,
  heatmap, ticker, clock, countdown and message.
- **Drag-and-drop editor** with undo, four ready-made layouts, and up to 8 pages that take turns on screen.
- **Your look:** theme, moving background, card style, page transitions, text size and spacing.
- **Privacy controls:** show full names, first names, initials or none, and hide photos or task titles.
- Boards update live and can throw confetti when a task is finished.
- Replace a board's link or switch it off at any time.

<details>
<summary>See the wallboard editor</summary>

![The wallboard editor, with a live preview and a list of widgets to add](docs/images/wallboard-editor.jpg)

</details>

### Themes

![The theme picker](docs/images/themes.jpg)

- 18 built-in themes, light and dark. The sign-in page, emails and browser icon follow the theme too.
- Each person can pick their own, or an admin can set one theme for everyone.
- Themes are plain JSON files. Download one, change the colours and install it, without rebuilding the app. See [docs/themes.md](docs/themes.md).

### Roles

| | Member | Project admin | Workspace admin |
| --- | :---: | :---: | :---: |
| See and work on tasks in their projects | ✓ | ✓ | ✓ |
| Delete tasks | Own | ✓ | ✓ |
| Edit a project and manage its members | | ✓ | ✓ |
| See every shared project | | | ✓ |
| Create, archive, restore and delete projects | | | ✓ |
| Invite people, and change or disable accounts | | | ✓ |
| Open everyone's activity report | | | ✓ |
| Manage wallboards, request pages and app settings | | | ✓ |

## Installation

### What you need

- A machine that can run Docker: Linux, macOS or Windows, including a home server or a small cloud server.
- Docker with Docker Compose v2 (the `docker compose` command).
- Internet access for the first build, which downloads packages and fonts.

There is no ready-made image to pull. Compose builds it from this repository.

### Install with Docker

1. Get the code:

   ```bash
   git clone https://github.com/davidbalmbra/taskmanager.git
   cd taskmanager
   ```

2. Optional: choose where your data goes, the port and the file owner. The defaults work for most people.

   ```bash
   cp .env.example .env
   ```

   Then edit `.env`. See [Configuration](#configuration).

3. Build and start it:

   ```bash
   docker compose up -d --build
   ```

4. Open `http://your-server:26548` and follow the setup wizard.

The container restarts by itself after a reboot. These commands are useful:

```bash
docker compose ps          # is it running and healthy?
docker compose logs -f     # follow the log
docker compose down        # stop it; your data stays
```

### Install without Docker

You need Node.js 22 or newer, and the `tar` command for backups.

```bash
git clone https://github.com/davidbalmbra/taskmanager.git
cd taskmanager
npm ci
npm run build
npm start
```

The app runs at <http://localhost:26548> and keeps its data in `./data`. Set `DATA_DIR` to use another folder. To keep it running after you
sign out, use a process manager such as systemd or pm2.

### Uninstall

`docker compose down --rmi local` removes the container and its image. Your data folder stays until you delete it yourself.

## Setting up your workspace

After the setup wizard, sign in as the admin and:

1. **Set the app's address and time zone** in **Settings › Email**. Links in emails use the address. Due dates,
   repeating tasks, digests and backups use the time zone, and Docker containers normally run in UTC.
2. **Connect email** on the same page, if you want it. Choose any SMTP server, [Resend](https://resend.com) or
   [Postmark](https://postmarkapp.com), then press **Send me a test**.
3. **Create a project.**
4. **Invite your team** from **Users**. Pick their role and projects. They get a link and choose their own name and password. Without email, copy
   the link and send it yourself. It lasts 7 days and works once.
5. **Adjust the statuses** in **Settings › Statuses** to match how you work.
6. **Check the backups** in **Settings › Backups**, and copy that folder somewhere else as well.

If someone forgets their password, an admin can send them a reset link from **Users**. It lasts 24 hours. Admins never see or set
other people's passwords.

## Configuration

Almost everything is set inside the app and stored in its database. The few things Docker has to know before the app starts
go in a `.env` file next to `docker-compose.yml`:

| Setting | Default | What it does |
| --- | --- | --- |
| `TM_DATA_DIR` | `${HOME}/Docker/Volumes/taskmanager/data` | Folder on your machine that holds all data |
| `TM_PORT` | `26548` | Port on your machine |
| `PUID` / `PGID` | `1000` / `1000` | User and group that own the data folder. Find yours with `id -u` and `id -g` |

Run `docker compose up -d` after changing it. Changing `TM_DATA_DIR` doesn't move existing data, so stop the app and move the folder first.

### Settings inside the app

| Tab | Who | What's there |
| --- | --- | --- |
| Application | Admins | The app's name |
| Appearance | Everyone | Your theme. Admins also set the default and install themes |
| My account | Everyone | Name, email, password, profile photo and email choices |
| People | Everyone | The people who can request tasks. Admins also manage their request pages |
| Claude & API | Everyone | Connect Claude, see connected apps and make API tokens |
| Statuses | Admins | The stages a task moves through, and which ones email the requester |
| Email | Admins | Provider, app address, time zone, digest, sending limit and log |
| Backups | Admins | Schedule, download, restore |

### What's in the data folder

| Path | Contents |
| --- | --- |
| `taskmanager.db` | The SQLite database, which also holds all settings. The `-wal` and `-shm` files beside it belong to it |
| `uploads/` | Attached files |
| `avatars/` | Profile photos |
| `backups/` | Backups, as `.tar.gz` files |

## Running it on the internet

Put the app behind a reverse proxy that handles HTTPS, and point it at port 26548. Then set the public address in
**Settings › Email**.

**Caddy** gets a certificate for you and needs only this:

```caddyfile
tasks.example.com {
    reverse_proxy localhost:26548
}
```

**Nginx** needs a few settings:

```nginx
server {
    listen 443 ssl;
    server_name tasks.example.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    client_max_body_size 55m;               # room for 50 MB uploads

    location / {
        proxy_pass http://127.0.0.1:26548;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_buffering off;                # live updates arrive straight away
        proxy_read_timeout 1h;
    }
}
```

With any other proxy, check these:

- **`X-Forwarded-Proto`** must be passed on, so sign-in cookies are marked secure.
- **`Host`** must be the public address, or saving changes can be refused.
- **`X-Forwarded-For`** should carry the visitor's real address, because the limit on failed sign-ins uses it.
- **Buffering** should be off, because live updates use a long-lived connection (server-sent events).

Make sure port 26548 isn't also open to the internet.

## Backups and moving servers

![The backups page: status, time until the next backup and the last two weeks](docs/images/backups.jpg)

The app backs itself up every night at 03:00 and keeps the newest 14 automatic backups. In **Settings › Backups** you can change the
schedule, back up now, and download, delete or restore a backup. If the app was off when a backup was due, it runs once the app is back.

Backups are ordinary `.tar.gz` files in the `backups` folder of your data folder. Each holds the database, attachments and profile photos.
A restore first saves a copy of what you have now, so you can undo it.

> [!WARNING]
> Backups sit on the same disk as the live data, so copy them to another machine or a cloud drive too.
> Keep the copies private: they include email provider keys, password hashes, and working links to request pages and wallboards.

**To move to another server:** install the app there, finish the setup wizard, copy a backup into the new server's `backups` folder, and restore it
from **Settings › Backups**. Your old accounts and passwords come back with it. The new server's version must be the same as the old one's or newer.

## Updating

Back up first (**Settings › Backups › Back up now**), then:

```bash
git pull
docker compose up -d --build
```

Database updates run by themselves when the app starts. Going back to an older version isn't supported once they've run, so keep the backup
you made.

<details>
<summary>Moving from the old Docker named volume</summary>

Early versions kept data in a Docker named volume. To copy it into the data folder:

```bash
docker compose down
VOL=$(docker volume ls -q | grep 'taskmanager-data$')
mkdir -p ~/Docker/Volumes/taskmanager/data
docker run --rm -v "$VOL":/from -v ~/Docker/Volumes/taskmanager/data:/to alpine cp -a /from/. /to/
docker compose up -d --build
```

Once the app works from the folder, remove the old volume with `docker volume rm "$VOL"`.

</details>

## Connecting Claude and other tools

The app has a built-in [MCP](https://modelcontextprotocol.io) server at `/api/mcp`, so you can ask Claude things like
“Audit example.com, then add what's outstanding to the Website project.”

**Claude Code**, which also works on a local network:

```bash
claude mcp add --transport http taskmanager https://tasks.example.com/api/mcp
```

Then run `/mcp` inside Claude Code to sign in.

**The Claude app:** go to **Settings › Connectors**, choose **Add custom connector** and paste the same address. The app must be reachable from the
internet over HTTPS.

Claude acts as the person who connected it and sees only what they can see. You can give it read-only access, and disconnect it
at any time.

For scripts and other MCP clients, make a personal API token in **Settings › Claude & API** and send it as `Authorization: Bearer <token>`.
Tokens can be read-only and can expire. There is no separate REST API.

The tools, sign-in details and token lifetimes are in [docs/claude.md](docs/claude.md).

## Keyboard and mouse shortcuts

| Where | Shortcut | What it does |
| --- | --- | --- |
| Task list | Ctrl/⌘ + click | Select a task |
| Task list | Shift + click | Select everything in between |
| Task list | Esc | Clear the selection |
| Task list or open task | Ctrl/⌘ + V | Attach a file or screenshot from the clipboard |
| Assignee menu | Shift + click | Pick several people |
| Comment box | Enter | Send |
| Comment box | Ctrl/⌘ + Enter | New line |
| Board, on a focused card | Shift + ← / → | Move it to the next status |
| Calendar, on a focused task | Alt + arrow keys | Move it to another day |
| Timeline, on a focused bar | ← / → | Move it by a day |
| Timeline, on a focused bar | Shift + ← / → | Move its due date only |
| Wallboard editor | Ctrl/⌘ + Z | Undo. Add Shift to redo |
| Wallboard editor, on a widget | Arrow keys | Move it. Add Shift to resize |
| Wallboard editor, on a widget | Delete | Remove it |

## Security and privacy

- **Your data stays with you.** It lives in your data folder. The app sends it out only through the things you connect: your email provider, and
  Claude or any other tool that you give access.
- **Passwords** are hashed with bcrypt. After 8 failed sign-ins for the same email and address, further tries are blocked for 15 minutes.
- **Sessions** last 30 days. Session cookies, API tokens, invitations and reset links are stored only as SHA-256 hashes.
- **Attachments** can be opened only by people who can see the task. Types that could run code, such as HTML and SVG, always download.
- **Disabling an account** signs that person out everywhere and stops their API tokens.
- **Request pages and wallboards are public to anyone with the link.** The links are too long to guess, but treat them like passwords. If one leaks,
  replace it or switch it off.
- **Email provider keys** are stored readable in the database, so keep the data folder and its backups private.
- The container runs the app as an ordinary user, not as root.

## Troubleshooting

<details>
<summary>The app doesn't start</summary>

Run `docker compose logs`. If the port is already in use, set another `TM_PORT` in `.env`. If it can't write to the data folder, set `PUID` and `PGID`
to the numbers from `id -u` and `id -g`.

</details>

<details>
<summary>I can't sign in, or I'm sent back to the sign-in page</summary>

Behind a proxy, check that it passes on `Host` and `X-Forwarded-Proto` as [shown above](#running-it-on-the-internet). After too many failed tries, wait 15 minutes.

</details>

<details>
<summary>I'm the only admin and I forgot my password</summary>

This makes a reset link for the first active admin. It works once and lasts 24 hours:

```bash
docker compose exec -T taskmanager node - <<'JS'
const crypto = require("crypto");
const db = require("better-sqlite3")("/data/taskmanager.db");
const user = db.prepare("select id, email from users where role = 'admin' and active = 1 order by id limit 1").get();
const token = crypto.randomBytes(32).toString("base64url");
db.prepare("insert into invites (id, token_hash, kind, email, user_id, expires_at) values (?, ?, 'reset', ?, ?, unixepoch() + 86400)")
  .run(crypto.randomUUID(), crypto.createHash("sha256").update(token).digest("hex"), user.email, user.id);
console.log(`Reset link for ${user.email}: /reset/${token}`);
JS
```

Add the path it prints to your app's address and open it.

</details>

<details>
<summary>Changes don't show up live</summary>

Your proxy is probably buffering responses. Turn buffering off and raise its read timeout.

</details>

<details>
<summary>Emails aren't arriving</summary>

**Settings › Email › Recent emails** lists every attempt. Click the icon beside a failed one to see why, then retry it. Links that go to the wrong place
mean the app's address isn't set on the same page.

</details>

<details>
<summary>Digests, repeating tasks or backups happen at the wrong hour</summary>

Set your time zone in **Settings › Email**.

</details>

<details>
<summary>Can I run several copies behind a load balancer?</summary>

No. Live updates and scheduled jobs live inside one process, and SQLite is a single file. Run one container for each data folder.

</details>

## Development

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:26548>. Development data goes in `./data`, which Git ignores. Delete that folder to start again.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server that reloads as you edit |
| `npm run build` | Production build, including type checks |
| `npm start` | Runs the production build |
| `npm run lint` | ESLint |
| `npx drizzle-kit generate` | Makes a database migration after you change `src/lib/db/schema.ts` |

Migrations run when the app starts. Don't edit or regenerate one that has already run anywhere, or older backups can't be restored.

### Where things are

| Path | Contents |
| --- | --- |
| `src/app` | Pages and API routes (Next.js App Router) |
| `src/app/actions` | Server actions: everything the interface can change |
| `src/components` | Interface components. `tasks/` has the four task views and `wall/` the wallboards |
| `src/lib` | Permissions, tasks, email, backups, reports and the MCP server |
| `src/lib/db` | Database schema and connection |
| `src/lib/themes` | Built-in themes |
| `src/instrumentation.ts` | Starts the scheduled jobs: digests, repeating tasks, reminders and backups |
| `drizzle` | Database migrations |
| `docs` | Guides to Claude and themes |

### Built with

[Next.js 16](https://nextjs.org) and React 19, TypeScript, [Tailwind CSS 4](https://tailwindcss.com), [Motion](https://motion.dev) for
animation, SQLite through better-sqlite3 and [Drizzle ORM](https://orm.drizzle.team), [Lucide](https://lucide.dev) icons, Nodemailer and the MCP
TypeScript SDK.

### Contributing

Bug reports and ideas are welcome as GitHub issues. For a code change, please run `npm run lint` and `npm run build` before you open a pull request. In
screenshots and sample data, use made-up names and `example.com` addresses.

## License

Released under the [MIT License](LICENSE). Copyright © 2026 David Balmbra.
