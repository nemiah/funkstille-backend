# Funkstille Backend

Self-hosted parental-control backend for [Funkstille](https://funkstille.app)
("radio silence"). PocketBase does everything: auth, realtime policy sync
(SSE), command channel, usage/event history, file storage for app icons —
and it serves the parent console same-origin from `pb_public/`.

**Companion repos:**

- [`funkstille-console`](https://github.com/nemiah/funkstille-console) — Svelte 5 parent console, built into `pb_public/`
- [`funkstille-android`](https://github.com/nemiah/funkstille-android) — Kotlin kid app (no Google services, no Firebase)

## Why PocketBase

One binary, one SQLite file, built-in auth + realtime + file storage.
The whole enforcement loop is: kid app ⇄ SSE ⇄ PocketBase ⇄ console.
No MQTT broker, no websocket server, no second database to back up.

## Architecture

```
┌──────────────┐   SSE/REST    ┌─────────────────────────┐
│  kid phone   │◄─────────────►│  PocketBase (Docker)    │
│  (Kotlin)    │               │  ├─ pb_data/   (SQLite) │
└──────────────┘               │  ├─ pb_hooks/  (JS)     │
                               │  ├─ pb_migrations/      │
┌──────────────┐   same-origin │  └─ pb_public/ (console)│
│  parent      │◄─────────────►│  Caddy (TLS)            │
│  browser     │               └─────────────────────────┘
└──────────────┘
```

### Collections

| Collection | Purpose |
|---|---|
| `devices` | auth collection — one account per kid phone |
| `policies` | screen/music budgets, reset times, `app_rules`, `time_blocks`, `parent_pin_hash`, `paused_until` |
| `commands` | one-shot commands: `lock`, `unlock`, `ping`, `sync`, `grant_time`, `pause`, `ring` |
| `time_grants` | bonus minutes granted by a parent (+/−) |
| `app_usage` | usage counters reported by the kid app every 5 min |
| `location_updates` | on-demand location pings |
| `events` | tamper/block/ring/location event feed shown in the console |
| `installed_apps` | app catalog with icons synced from the kid phone |
| `pairing_codes` | one-time codes with TTL (cleanup cron in `pb_hooks`) |

API rules keep it tight: a device token may only read/write **its own** rows
(`owner = @request.auth.id` style rules); parent users own their devices.

## Quick start

Requirements: a small VPS, Docker + Docker Compose, a domain with DNS
pointing at it.

```bash
git clone https://github.com/nemiah/funkstille-backend.git
cd funkstille-backend/deploy

# 1. point Caddy at your domain (see Caddyfile)
$EDITOR Caddyfile

# 2. bring it up (PocketBase runs the migrations automatically)
docker compose up -d --build
docker compose logs -f          # wait for "certificate obtained"

# 3. create the admin account (PocketBase admin UI /_/)
docker compose exec pocketbase /pb/pocketbase superuser upsert \
    admin@example.com 'Choose-a-Strong-Password'
```

Details, port quirks (443 already occupied?) and backup notes:
[`deploy/README.md`](deploy/README.md).

Then:

1. **Console** — build [`funkstille-console`](https://github.com/nemiah/funkstille-console) and rsync `dist/` into `pb_public/` on the server. The console is then reachable at `https://your-domain:8443/` (same origin, no CORS).
2. **Parent user** — create a user in the `users` collection (PocketBase admin UI, tick *verified*). That account logs into the console.
3. **Kid app** — build [`funkstille-android`](https://github.com/nemiah/funkstille-android) with your server URL, install, pair with a code from the console.

## Security model (honest version)

- **PIN sync:** the parent PIN is stored as `sha256("funkstille:v1:" + pin)`
  in the policy — console and kid app verify locally against the same hash.
  The PIN never travels the wire again after being set.
- **Brute force:** wrong PINs trigger an escalating lockout on the device
  (5 s → 15 min) and a `tamper` event in your feed.
- **Standard tier (device admin):** blocks plain uninstalls; the app
  PIN-walls Settings/uninstaller (protected surfaces). A determined kid
  with physical access can still reach safe mode — see limits below.
- **Locked-down tier (device owner):** after a factory reset, provision
  with `adb shell dpm set-device-owner de.nemiah.funkstille/.KidDeviceAdminReceiver`
  — then uninstallation, safe mode and USB debugging are OS-enforced dead
  ends. Requires wiping the device, so decide before handing it over.
- **Transport:** HTTPS via Caddy (Let's Encrypt). No third-party endpoints
  anywhere — the kid app talks to exactly one host: yours.

## Operations

```bash
# backup (the only stateful directory)
docker compose exec pocketbase /pb/pocketbase backup  # or: tar the pb_data volume

# reset a forgotten superuser password
docker compose exec pocketbase /pb/pocketbase superuser upsert \
    admin@example.com 'New-Password'

# update hooks/migrations (they are volumes, just sync the files)
docker compose restart pocketbase
```

## License

MIT — see [LICENSE](LICENSE).
