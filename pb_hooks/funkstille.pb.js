/// <reference path="../pb_data/types.d.ts" />

// =====================================================================
// Funkstille — pairing + maintenance hooks
//
//  POST /api/funkstille/pair       guest: code -> device token
//  POST /api/funkstille/pair-code  parent: create a fresh 6-digit code
//  cron funkstille_cleanup         nightly pruning
// =====================================================================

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

    // sane initial policy (parent edits it in the console later)
    const policy = new Record($app.findCollectionByNameOrId("policies"))
    policy.set("device", device.get("id"))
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
    $app.save(policy)

    // feed entry
    const event = new Record($app.findCollectionByNameOrId("events"))
    event.set("device", device.get("id"))
    event.set("type", "paired")
    event.set("message", name + " paired successfully")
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
    rec.set("device_name", body["deviceName"] || "Kid phone")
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
