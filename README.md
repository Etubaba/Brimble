# Brimble Shipyard

A self-contained deployment pipeline that takes a Git repository or uploaded project, builds it into a container image with [Railpack](https://railpack.io), runs it via Docker, and routes traffic through [Caddy](https://caddyserver.com) — all from a single UI.

---

## Brimble deploy

**Live URL:** https://brimble-shipyard.brimble.app/

The deploy currently fails. This project is a Docker-centric stack (it requires Docker socket access, spawns containers at runtime, and runs Caddy as a sidecar) — it's fundamentally a self-hosted infra tool rather than a typical web app. Brimble's platform targets standard web apps and APIs, so there's an inherent mismatch: there's no way to mount `/var/run/docker.sock`, run privileged containers, or bring up a multi-service Compose stack with shared volumes on a managed PaaS.

**Feedback on the experience:**

- **Onboarding is smooth** — connecting a GitHub repo and triggering a deploy took under two minutes.
- **Build logs are visible in the UI**, which is exactly the kind of feature this project also implements. Seeing it done well in production was a useful reference.
- **The failure mode was opaque** — the deploy failed without a clear error explaining _why_ (missing Docker socket, unsupported Compose file, etc.). A message like "multi-container Compose stacks are not supported" would save a lot of time.
- **No Compose support** — Brimble appears to target single-service deployments. Supporting `docker-compose.yml` with multiple services (even partially) would unlock a much wider class of projects.
- **Environment variable UX is good** — the dashboard for setting env vars is clean and straightforward.

Overall the platform is well-polished for its target use case (frontend + simple backend). The gap is infrastructure-level workloads that need runtime Docker access or multi-service orchestration.

---

## Architecture

```
Browser
  └─► Caddy :80
        ├─► /api/*      → Deployer API  (port 5100)
        ├─► /apps/:id/* → Running container (dynamic port, 30000–39999)
        └─► /*          → Vite dev server (port 3000)

Deployer API
  ├─ POST /api/deployments     — accepts git URL or zip upload, triggers pipeline
  ├─ GET  /api/deployments     — list all deployments
  ├─ GET  /api/deployments/:id — single deployment details
  ├─ GET  /api/deployments/:id/logs  — SSE log stream (live + historical replay)
  └─ POST /api/deployments/:id/stop  — stop running container

Pipeline (per deployment)
  1. Clone repo (git clone --depth 1) or extract upload
  2. railpack build -t shipyard/<id>:latest
  3. docker run -d -p <port>:8080 shipyard/<id>:latest
  4. Write Caddyfile snippet → Caddy reload
```

**State** lives in Postgres. Logs are persisted per-deployment and replayed when a new SSE client connects, so you can scroll back through the full build history.

---

## Quick start

### Prerequisites

- Docker Engine + Docker Compose (no other installs needed)

### Run it

```bash
git clone <this-repo>
cd brimble-shipyard
docker compose up -d
```

Open **http://localhost** — the UI is live.

The deployer API is at **http://localhost:5100**.

### Environment variables

All services use sensible defaults. Override via a `.env` file at the repo root if needed:

| Variable             | Default                                             | Description                                       |
| -------------------- | --------------------------------------------------- | ------------------------------------------------- |
| `DATABASE_URL`       | `postgres://shipyard:shipyard@db:5432/shipyard_dev` | Postgres connection string                        |
| `RAILPACK_BIN`       | `/workspace/tools/railpack`                         | Path to Railpack binary                           |
| `CADDY_SNIPPETS_DIR` | `/workspace/Caddyfile.d`                            | Directory Caddy watches for per-deployment routes |
| `PG_SSL`             | `false`                                             | Set to `true` to enable TLS on the DB connection  |

---

## Local development (without Docker)

```bash
yarn install

# Start Postgres
yarn dev:db

# Wait for DB and migrate
yarn wait:db && yarn migrate

# Start deployer (port 5100) and frontend (port 3000) in parallel
yarn dev
```

Or run workspaces individually:

```bash
# API / deployer
cd shipyard-api && yarn deployer:dev

# UI
cd shipyard-ui && yarn dev
```

---

## How log streaming works

Build and deploy logs stream to the browser via **Server-Sent Events (SSE)** — not polling. The deployer emits log lines through an in-process `EventEmitter` and writes each one to Postgres. When the frontend opens `/api/deployments/:id/logs`:

1. All historical log rows are replayed immediately so you see prior output.
2. New lines from the active pipeline are pushed in real time.
3. The `EventSource` connection is held open until the client navigates away or the server closes it.

The frontend uses a `useSSELogs(id)` hook that opens an `EventSource`, accumulates lines into state, and auto-scrolls the terminal pane.

---

## Pipeline decisions

**Why Railpack instead of a handwritten Dockerfile?**  
Railpack detects the language/framework and produces a minimal, reproducible image without any configuration. It handles Node, Go, Python, and others automatically — the pipeline works on any repo without needing to know what's inside it.

**Why Caddy for ingress?**  
Caddy's file-based config (`import Caddyfile.d/*.caddy`) means we can add a new reverse-proxy route for a container simply by writing a file and calling `caddy reload` — no config templating, no restart. It also handles HTTP/2 and automatic HTTPS when deployed publicly with zero extra setup.

**Why Postgres instead of SQLite?**  
SQLite's write-lock behaviour causes contention when multiple pipelines are running concurrently and all try to append log rows. Postgres handles concurrent writers cleanly and is already running as a Compose service, so there's no operational overhead.

---

## Project structure

```
.
├── shipyard-api/          # Express deployer API + NestJS scaffold
│   └── deployer/
│       ├── index.ts       # HTTP routes, SSE endpoint
│       ├── pipeline.ts    # Build + run pipeline (Railpack → Docker → Caddy)
│       └── db.ts          # Postgres pool, queries
├── shipyard-ui/           # Vite + TanStack Router/Query frontend
│   └── src/routes/
│       ├── index.tsx      # Dashboard — deployments table + create form
│       └── deployments.$id.tsx  # Detail page — live log terminal (SSE)
├── Caddyfile              # Static routes (dev server, deployer API)
├── Caddyfile.d/           # Per-deployment route snippets (generated at runtime)
├── docker-compose.yml
└── tools/
    └── railpack            # Railpack binary (bundled for offline use)
```

---

## Sample app

A minimal Node.js app is included in [`sample-app/`](./sample-app). It listens on port 8080 (the port the pipeline expects) and serves a simple HTML page. To deploy it, push `sample-app/` to a public GitHub repo and paste the URL into the New Deployment form.

---

## What I'd do with more time

- **Zero-downtime redeploys** — start the new container, wait for the health check, then swap the Caddy route and stop the old container.
- **Build cache reuse** — mount a shared Railpack cache volume so layer re-use actually works across deployments.
- **Rollback** — store image tags in Postgres and add a `POST /api/deployments/:id/rollback` endpoint that re-runs the `docker run` step with a previous tag.
- **Proper process management** — right now stopped containers are cleaned up on demand. In production I'd run a reaper job that prunes orphaned containers.
- **Auth** — the API is wide-open. Even a static bearer token in the Compose env would be a meaningful improvement for a shared environment.

## What I'd rip out

- The NestJS scaffold (`shipyard-api/src/`) is unused — the real API lives in `deployer/`. I'd delete the NestJS layer entirely and keep only the Express deployer.
- `tools/mark_builds_stopped.js` is a maintenance script that should live as a migration, not a loose tool file.

This README explains how to run the system for local development and how to run it via Docker Compose.
