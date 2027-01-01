# AGENTS.md — Funkstille Backend

Guidance for coding agents working in this repo. Read this before changing
anything; several contracts here are load-bearing across three repos.

## What this is

PocketBase backend for Funkstille, a self-hosted parental-control system:

- `deploy/` — Dockerfile (PB version pinned via `ARG PB_VERSION`),
  docker-compose (pocketbase + caddy), Caddyfile
- `pb_hooks/funkstille.pb.js` — pairing route (`/api/funkstille/pair-code`,
  parent-auth), pairing-code generation, TTL cleanup cron, commands
  `status` default, `/api/funkstille/set-parent-pin` (writes the PIN hash
  into ALL policies of the caller + version bump = SSE signal)
- `pb_migrations/` — full schema, applied automatically on PocketBase start

Companion repos (keep contracts in sync!):
`funkstille-console` (Svelte parent console → built into `pb_public/`),
`funkstille-android` (Kotlin kid app).

## Collections and their shape

| Collection | Key facts |
|---|---|
| `devices` | auth collection, one account per kid phone; `name`, `model`, `app_version`, `last_seen`, `protection_tier` (`standard`/`owner`), `paused_until` |
| `policies` | `version`, `screen_minutes`, `screen_reset`, `music_minutes`, `music_reset`, `warn_at` (JSON), `bonus_cap`, `parent_pin_hash`, `app_rules` (JSON), `time_blocks` (JSON) |
| `commands` | `type` ∈ lock/unlock/ping/sync/grant_time/pause/ring/ring_stop, `status` (hook defaults), device-scoped |
| `time_grants` | signed minutes allowed (negative = revoke), consumed by the kid app |
| `app_usage` | counters: `used_day`, `screen_used_ms`/`screen_music`-style usage fields, `current_app` |
| `location_updates` | on-demand pings (lat/lng/accuracy), not continuous tracking |
| `events` | `type`/`message` feed: tamper, app_blocked, media_paused, ring, ping, paused, unpaused, unlocked, info |
| `installed_apps` | kid-phone app catalog, `icon` is a file field |
| `pairing_codes` | one-time codes, TTL enforced by the hook cron |

## Load-bearing contracts — do not change unilaterally

1. **Parent PIN hash**: `sha256("funkstille:v1:" + pin)` stored in
   `policies.parent_pin_hash`. Verified locally by BOTH the console
   (`src/lib/util.js`, `PIN_PREFIX`) and the kid app
   (`PolicyEngine.kt`, `PIN_PREFIX`). Changing one side breaks the other.
   The per-policy copies are pure transport for offline verification —
   the ONLY write path is `/api/funkstille/set-parent-pin` (one PIN for
   every device of the owner; new pairings inherit it via the clone).
   Do not add per-device PIN writes back to the console.
2. **Realtime subscribe protocol**: clients POST `/api/realtime` with
   `{"clientId", "subscriptions": ["<collection>/*?options=<urlencoded-filter>"]}`
   — subscriptions are an **array of topic strings**, not an object.
   Kid app subscribes to `commands`, `time_grants`, `policies`, filtered
   by its device id.
3. **API rules**: device tokens may only touch their own rows
   (`owner = @request.auth.id`-style). New collections must follow the
   same pattern.
4. **Same-origin console**: `pb_public/` is served by PocketBase itself.
   No CORS handling anywhere — don't "fix" that.

## Working in this repo

- Migrations are additive and ordered; never edit an applied migration,
  add a new one. Test against a **copy** of `pb_data/` first — it is the
  only stateful directory (SQLite + uploaded icons) and must never be
  committed.
- PocketBase version is pinned in `deploy/Dockerfile`; releases moved off
  GitHub in Oct 2026, downloads come from `ganigeorgiev.com`.
- `pb_hooks/*.pb.js` runs inside PocketBase (JSVM): no npm, no imports
  beyond the `pb` global; keep hooks dependency-free.
- TLS note: the Caddyfile disables the TLS-ALPN challenge because it
  probes port 443 unconditionally; deployments with a free 443 can drop
  that plus the `https_port 8443` override.

## Verify changes

```bash
cd deploy
docker compose up -d --build
docker compose logs -f pocketbase    # migrations apply on boot
curl -sk https://localhost:8443/api/health
```

No test suite exists; verification is manual against a running instance.
Keep it that way honestly documented when you change behavior.
