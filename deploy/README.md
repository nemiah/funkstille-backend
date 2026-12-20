# Funkstille Backend — Deployment

PocketBase + Caddy on a single host via Docker Compose.

## What you need

- A small VPS (Debian/Ubuntu) with Docker + Docker Compose
- A domain with an A/AAAA record pointing at the host

## Files

| File | Role |
|---|---|
| `Dockerfile` | PocketBase image (version pinned via `ARG PB_VERSION`) |
| `docker-compose.yml` | pocketbase + caddy services, volume wiring |
| `Caddyfile` | TLS + reverse proxy |

PocketBase reads `pb_data/`, `pb_hooks/`, `pb_migrations/`, `pb_public/`
from the repo root — `docker-compose.yml` mounts them into the container.
`pb_hooks/` (route/cron JS) and `pb_migrations/` (schema) ship with the
repo and run automatically on start.

## URLs (with the default Caddyfile)

- API / app traffic: `https://your-domain:8443`
- PocketBase admin UI: `https://your-domain:8443/_/`
- Health check: `https://your-domain:8443/api/health`

## First bring-up

```bash
mkdir -p pb_data pb_public
docker compose up -d --build
docker compose logs -f          # wait for "certificate obtained" from Caddy
```

Then open the admin UI **immediately** and create the superuser account:

```bash
docker compose exec pocketbase /pb/pocketbase superuser upsert \
    admin@example.com 'Choose-a-Strong-Password'
```

## Port notes

The shipped Caddyfile serves HTTPS on **8443** because port 443 was
already occupied on the original deployment host (a crossbar.io
container). If 443 is free on yours, delete the `https_port 8443` global
option and map `443:443` in `docker-compose.yml` — URLs become the
normal `https://your-domain`.

The Caddyfile explicitly disables the **TLS-ALPN challenge** (it always
probes port 443); with `https_port 8443` the HTTP-01 challenge on port 80
is used instead. Keep port 80 mapped in any case.

## Directory roles

| Path | Role |
|---|---|
| `pb_data/` | ⚠️ the only state — SQLite + uploaded files. Never overwritten, only backed up |
| `pb_hooks/` | from the repo, mounted read-write |
| `pb_migrations/` | from the repo, run automatically on start |
| `pb_public/` | parent console build output (see funkstille-console repo) |

## Updates

```bash
# sync new hooks/migrations into place, then:
docker compose restart pocketbase
```

## Backups

`pb_data/` contains everything (SQLite, uploaded icons, logs config).
Simplest reliable backup while running:

```bash
docker compose exec pocketbase /pb/pocketbase backup
```

or stop-and-tar the directory during a quiet minute.
