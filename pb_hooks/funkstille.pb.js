/// <reference path="../pb_data/types.d.ts" />

// =====================================================================
// Funkstille — pairing + maintenance hooks
//
//  POST /api/funkstille/pair       guest: code -> device token
//  POST /api/funkstille/pair-code  parent: create a fresh 6-digit code
//  POST /api/funkstille/set-parent-pin  parent: one PIN for all devices
//  GET  /api/funkstille/info       version handshake (console + app)
//  cron funkstille_cleanup         nightly pruning
// =====================================================================

// ---------------------------------------------------------------------
// API COMPATIBILITY HANDSHAKE
//
// api:        what THIS server provides (fields + routes). Bump on every
//             incompatible change (renamed fields, changed semantics).
// min_client: the LOWEST client API level this server still tolerates.
//             Clients below that are known-broken → must update.
//
// History:
//   1 — everything before badge_visible/badge_position
//   2 — policies.badge_visible + policies.badge_position + this endpoint
//
// Clients bake in their own requirements:
//   console (src/lib/api.js): REQUIRED_API / CLIENT_API
//   app (PbApi.kt):           REQUIRED_API / APP_API
// ---------------------------------------------------------------------
routerAdd("GET", "/api/funkstille/info", (e) => {
    return e.json(200, {
        api: 2,
        min_client: 1,
        name: "funkstille",
    })
})

// ---------------------------------------------------------------------
// Pair: child device exchanges a one-time code for its own auth token.
// The device never learns its password (random throwaway, token only).
// ---------------------------------------------------------------------
routerAdd("POST", "/api/funkstille/pair", (e) => {
    const body = new DynamicModel({
        "code":       "",
        "deviceName": "",
        "model":      "",
        "appVersion": "",
    })
    e.bindBody(body)

    const code = (body["code"] || "").toString()
    // sanitised (also protects the inline filter below)
    if (!/^\d{6}$/.test(code)) {
        return e.json(400, { "error": "code must be 6 digits" })
    }

    let codeRecord
    try {
        codeRecord = $app.findFirstRecordByFilter(
            "pairing_codes",
            `code = "${code}" && used = false && expires > @now`
        )
    } catch (err) {
        return e.json(404, { "error": "unknown, already used or expired code" })
    }

    // create the device auth record
    const collection = $app.findCollectionByNameOrId("devices")
    const device = new Record(collection)

    const name = codeRecord.get("device_name") || body["deviceName"] || "Kid device"
    device.set("name", name)
    device.set("model", body["model"] || "")
    device.set("app_version", body["appVersion"] || "")
    device.set("protection_tier", "standard")
    device.set("owner", codeRecord.get("user"))
    device.set("email", "device-" + $security.randomString(12).toLowerCase() + "@funkstille.local")
    device.set("password", $security.randomString(32))
    device.set("verified", true)

    $app.save(device)

    // burn the code
    codeRecord.set("used", true)
    codeRecord.set("used_at", new Date().toISOString())
    codeRecord.set("device", device.get("id"))
    $app.save(codeRecord)

    // policy: clone the parent's most recently configured policy when one
    // exists (a re-pair after reinstall must not silently reset the rules,
    // PIN and budgets — that bit us once: the kid ran with 120 min default
    // and no PIN for hours). Falls back to sane defaults for the first phone.
    const policy = new Record($app.findCollectionByNameOrId("policies"))
    policy.set("device", device.get("id"))

    let clonedFrom = ""
    try {
        const ownDevices = $app.findRecordsByFilter(
            "devices",
            `id != "${device.get("id")}" && owner = "${codeRecord.get("user")}"`,
            "-updated", 50, 0,
        )
        let sourcePolicy = null
        for (const d of ownDevices) {
            try {
                const p = $app.findFirstRecordByFilter(
                    "policies",
                    `device = "${d.get("id")}"`,
                )
                if (p) { sourcePolicy = p; break }
            } catch (err) { /* device without policy */ }
        }
        if (sourcePolicy) {
            clonedFrom = sourcePolicy.get("device") || ""
            policy.set("version", sourcePolicy.get("version") || 1)
            policy.set("screen_minutes", sourcePolicy.get("screen_minutes"))
            policy.set("screen_reset", sourcePolicy.get("screen_reset"))
            policy.set("music_minutes", sourcePolicy.get("music_minutes"))
            policy.set("music_reset", sourcePolicy.get("music_reset"))
            policy.set("warn_at", sourcePolicy.get("warn_at"))
            policy.set("bonus_cap", sourcePolicy.get("bonus_cap"))
            policy.set("app_rules", sourcePolicy.get("app_rules"))
            policy.set("time_blocks", sourcePolicy.get("time_blocks"))
            policy.set("parent_pin_hash", sourcePolicy.get("parent_pin_hash"))
        }
    } catch (err) {
        $app.logger().warn("funkstille pair: policy clone failed", "err", "" + err)
    }

    if (!clonedFrom) {
        policy.set("version", 1)
        policy.set("screen_minutes", 120)
        policy.set("screen_reset", "00:00")
        policy.set("music_minutes", 120)
        policy.set("music_reset", "00:00")
        policy.set("warn_at", [15, 5])
        policy.set("bonus_cap", 60)
        policy.set("app_rules", {})
        policy.set("time_blocks", [])
        policy.set("parent_pin_hash", "")
    }
    $app.save(policy)

    // feed entry
    const event = new Record($app.findCollectionByNameOrId("events"))
    event.set("device", device.get("id"))
    event.set("type", "paired")
    event.set("message", clonedFrom
        ? name + " paired successfully — Richtlinie von einem bestehenden Gerät übernommen"
        : name + " paired successfully")
    $app.save(event)

    return e.json(200, {
        "token":      device.newAuthToken(),
        "deviceId":   device.get("id"),
        "deviceName": name,
    })
})

// ---------------------------------------------------------------------
// Pair-code: parent console calls this to generate a fresh code.
// Only parent (`users`) accounts may do this — not devices, not guests.
// ---------------------------------------------------------------------
// Set the parent PIN for ALL devices of the caller in one request.
// The kid-side wall verifies OFFLINE against each policy's parent_pin_hash,
// so the per-policy copies stay as transport — but the console writes them
// exclusively through this route, which keeps every device (and every
// future pairing clone) on the same PIN. Version bump = SSE switch signal
// for the app to apply it immediately.
routerAdd("POST", "/api/funkstille/set-parent-pin", (e) => {
    if (!e.auth || e.auth.collection().name !== "users") {
        return e.json(401, { "error": "parent account required" })
    }

    const body = new DynamicModel({ "pin_hash": "" })
    e.bindBody(body)

    const pinHash = (body["pin_hash"] || "").toString()
    if (pinHash !== "" && !/^[0-9a-f]{64}$/.test(pinHash)) {
        return e.json(400, { "error": "pin_hash must be empty or 64 hex chars" })
    }

    const devices = $app.findRecordsByFilter(
        "devices",
        `owner = "${e.auth.id}"`,
        "", 100, 0,
    )

    let updated = 0
    for (const d of devices) {
        try {
            const p = $app.findFirstRecordByFilter(
                "policies",
                `device = "${d.get("id")}"`,
            )
            if (p && p.get("parent_pin_hash") !== pinHash) {
                p.set("parent_pin_hash", pinHash)
                p.set("version", (p.get("version") || 0) + 1)
                $app.save(p)
                updated++
                const event = new Record($app.findCollectionByNameOrId("events"))
                event.set("device", d.get("id"))
                event.set("type", "pin_changed")
                event.set("message", "Eltern-PIN über die Konsole geändert (gilt für alle Geräte)")
                $app.save(event)
            }
        } catch (err) { /* device without policy */ }
    }

    return e.json(200, { "updated": updated })
})

routerAdd("POST", "/api/funkstille/pair-code", (e) => {
    if (!e.auth || e.auth.collection().name !== "users") {
        return e.json(401, { "error": "parent account required" })
    }

    const body = new DynamicModel({ "deviceName": "" })
    e.bindBody(body)

    const code = $security.randomStringWithAlphabet(6, "0123456789")
    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString()

    const rec = new Record($app.findCollectionByNameOrId("pairing_codes"))
    rec.set("code", code)
    rec.set("user", e.auth.id)
    // empty when the parent didn't name it — the PAIR route then falls
    // through to the device-side name (the app's localized field), so a
    // hard-coded English default can never leak into the toast again
    rec.set("device_name", body["deviceName"] || "")
    rec.set("expires", expires)
    $app.save(rec)

    return e.json(200, { "code": code, "validMinutes": 15 })
})

// ---------------------------------------------------------------------
// Defensive default: commands created without an explicit status are
// considered pending regardless of which client version sent them.
// ---------------------------------------------------------------------
onRecordCreateRequest("commands", (e) => {
    if (!e.record.get("status")) {
        e.record.set("status", "pending")
    }
    e.next()
})

// ---------------------------------------------------------------------
// Nightly cleanup: stale pairing codes and old location points.
// ---------------------------------------------------------------------
cronAdd("funkstille_cleanup", "17 3 * * *", () => {
    $app.logger().info("funkstille cleanup", "phase", "start")

    const codeCutoff = new Date(Date.now() - 2 * 24 * 3600 * 1000)
        .toISOString().replace("T", " ")
    let codes = $app.findRecordsByFilter(
        "pairing_codes",
        `(used = true || expires < @now) && created < "${codeCutoff}"`,
        "", 500, 0,
    )
    for (const rec of codes) {
        $app.delete(rec)
    }

    const locCutoff = new Date(Date.now() - 30 * 24 * 3600 * 1000)
        .toISOString().replace("T", " ")
    const locs = $app.findRecordsByFilter(
        "location_updates",
        `created < "${locCutoff}"`,
        "", 500, 0,
    )
    for (const rec of locs) {
        $app.delete(rec)
    }

    $app.logger().info("funkstille cleanup", "deleted", codes.length + locs.length)
})
