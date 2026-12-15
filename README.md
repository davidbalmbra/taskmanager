# Taskmanager

A self-hosted task manager for small teams, built on Next.js and SQLite.

## Run it with Docker

```bash
docker compose up -d --build
```

Then open http://your-server:3000. The first visit shows a setup wizard where you
name the workspace and create the admin account. After that, everyone lands on the
sign-in page.

No environment variables are needed. Every setting is stored in the SQLite
database inside the `/data` volume, along with uploaded files. Back up that volume
and you've backed up everything.

### Behind a reverse proxy

Point your subdomain at port 3000. Pass `X-Forwarded-Proto` so sign-in cookies are
marked secure over HTTPS (Nginx Proxy Manager, Caddy and Traefik do this by default).

### Updating

```bash
git pull
docker compose up -d --build
```

Database migrations run automatically when the container starts.

## Develop locally

```bash
npm install
npm run dev
```

Data is written to `./data`. After changing `src/lib/db/schema.ts`, run
`npx drizzle-kit generate` to create a migration.

## Stack

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Motion for animation,
SQLite via better-sqlite3 and Drizzle ORM, bcrypt password hashing and
database-backed sessions.
