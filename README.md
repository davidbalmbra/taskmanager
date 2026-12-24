# Taskmanager

A self-hosted task manager for small teams, built on Next.js and SQLite.

## Run it with Docker

```bash
docker compose up -d --build
```

Then open http://your-server:26548. The first visit shows a setup wizard where you
name the workspace and create the admin account. After that, everyone lands on the
sign-in page.

No environment variables are needed. Every setting is stored in the SQLite
database, which lives with uploaded files in a normal folder on your machine:

```
~/Docker/Volumes/taskmanager/data
```

Docker creates it on first start.

### Backups

The app backs itself up every night at 03:00 and keeps the last 14 automatic backups. Change the
days, time and number to keep in **Settings › Backups**, where you can also back up now, download,
delete and restore. Backups are ordinary `.tar.gz` files in the `backups` folder of the data folder:

```
~/Docker/Volumes/taskmanager/data/backups
```

Each one holds the database (`taskmanager.db`), `uploads` and `avatars`. To move to another server,
copy a backup into the new server's `backups` folder and restore it from Settings.

Two things to know:

- Backups sit on the same disk as the live data. Copy the folder to another machine or a cloud
  drive too, so a broken disk can't take both.
- A backup holds everything in the database, including email provider keys and password hashes.
  Store copies somewhere private.

### Changing the data folder, port or file owner

Copy `.env.example` to `.env` next to `docker-compose.yml` and edit it. Docker Compose
reads it automatically:

| Setting | Default | What it does |
| --- | --- | --- |
| `TM_DATA_DIR` | `${HOME}/Docker/Volumes/taskmanager/data` | Folder holding the database and uploads |
| `TM_PORT` | `26548` | Port on your machine |
| `PUID` / `PGID` | `1000` / `1000` | User and group that own the data folder (`id -u`, `id -g`) |

Then run `docker compose up -d` again.

### Moving from the old named volume

Earlier versions kept data in a Docker named volume. To copy it into the folder:

```bash
docker compose down
VOL=$(docker volume ls -q | grep 'taskmanager-data$')   # the old volume, e.g. tasksmanager_taskmanager-data
mkdir -p ~/Docker/Volumes/taskmanager/data
docker run --rm -v "$VOL":/from -v ~/Docker/Volumes/taskmanager/data:/to alpine cp -a /from/. /to/
docker compose up -d --build
```

Once the app works from the folder, you can remove the old volume with `docker volume rm "$VOL"`.

### Behind a reverse proxy

Point your subdomain at port 26548. Pass `X-Forwarded-Proto` so sign-in cookies are
marked secure over HTTPS (Nginx Proxy Manager, Caddy and Traefik do this by default).

### Changing the port

The app listens on 26548. To publish it on a different port, set `TM_PORT` in `.env`
(see above), for example `TM_PORT=8080`.

### Updating

```bash
git pull
docker compose up -d --build
```

Database migrations run automatically when the container starts.

## Connect Claude

Claude can read and manage your tasks through the built-in MCP server at `/api/mcp`.

To connect, add it as a custom connector in Claude, or with `claude mcp add` in Claude Code. You then sign in and approve access.

For full steps, see [docs/claude.md](docs/claude.md) or **Settings › Claude & API**.

## Develop locally

```bash
npm install
npm run dev
```

Open http://localhost:26548. Data is written to `./data`. After changing `src/lib/db/schema.ts`, run
`npx drizzle-kit generate` to create a migration.

## Stack

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Motion for animation,
SQLite via better-sqlite3 and Drizzle ORM, bcrypt password hashing and
database-backed sessions.
