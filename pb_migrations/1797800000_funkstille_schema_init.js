/// <reference path="../pb_data/types.d.ts" />

// Funkstille — initial schema
// Collections: devices (auth), policies, commands, app_usage,
// location_updates, events, time_grants, pairing_codes.
//
// ID scheme (15 chars, deterministic):
//   collections: fs_dev_/fs_pol_/fs_cmd_/fs_usg_/fs_loc_/fs_evt_/fs_grt_/fs_prg_ + "00000001"
//   fields:      "fld" + 12-digit counter
//
// Rule semantics: "" = superuser/hooks only, expression = conditional,
// device token rules compare @request.auth.id with the device relation.

migrate((app) => {
  const usersId = app.findCollectionByNameOrId("users").id;
  const DEVICES = "fs_dev_00000001";

  const BOTH = "device = @request.auth.id || device.owner = @request.auth.id";
  const PARENT = "device.owner = @request.auth.id";
  const KID = "device = @request.auth.id";

  const collections = [
    {
      // ---------------------------------------------------------------
      // devices (auth) — one record per kid phone, own auth token
      // ---------------------------------------------------------------
      id: DEVICES,
      type: "auth",
      name: "devices",
      system: false,
      fields: [
        { id: "fld000000000001", type: "text", name: "name", required: true },
        { id: "fld000000000002", type: "text", name: "model" },
        { id: "fld000000000003", type: "text", name: "app_version" },
        { id: "fld000000000004", type: "select", name: "protection_tier", values: ["standard", "owner"], maxSelect: 1 },
        { id: "fld000000000005", type: "relation", name: "owner", collectionId: usersId, cascadeDelete: false, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000006", type: "date", name: "last_seen" },
      ],
      indexes: [
        "CREATE INDEX `idx_fsdev_owner` ON `devices` (`owner`)",
      ],
      listRule: "id = @request.auth.id || owner = @request.auth.id",
      viewRule: "id = @request.auth.id || owner = @request.auth.id",
      createRule: "", // pairing hook only
      updateRule: "id = @request.auth.id || owner = @request.auth.id",
      deleteRule: "owner = @request.auth.id",
    },
    {
      // ---------------------------------------------------------------
      // policies — one per device; the kid app caches this locally
      // ---------------------------------------------------------------
      id: "fs_pol_00000001",
      type: "base",
      name: "policies",
      system: false,
      fields: [
        { id: "fld000000000007", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000008", type: "number", name: "version", onlyInt: true },
        { id: "fld000000000009", type: "number", name: "screen_minutes", min: 0 },
        { id: "fld000000000010", type: "text", name: "screen_reset" },   // "HH:mm"
        { id: "fld000000000011", type: "number", name: "music_minutes", min: 0 },
        { id: "fld000000000012", type: "text", name: "music_reset" },    // "HH:mm"
        { id: "fld000000000013", type: "json", name: "warn_at" },       // e.g. [15, 5]
        { id: "fld000000000014", type: "number", name: "bonus_cap", min: 0 },
        { id: "fld000000000015", type: "json", name: "app_rules" },      // three-list model { blocked|available|restricted|music|screen|both }
        { id: "fld000000000016", type: "json", name: "time_blocks" },    // [{name, days, start, end, include_available, music_allowed}]
        { id: "fld000000000017", type: "text", name: "parent_pin_hash" },
      ],
      indexes: [
        "CREATE UNIQUE INDEX `idx_fspol_device` ON `policies` (`device`)",
      ],
      listRule: BOTH,
      viewRule: BOTH,
      createRule: PARENT,
      updateRule: PARENT,
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // commands — device pulls these; statuses: pending → done/expired
      // ---------------------------------------------------------------
      id: "fs_cmd_00000001",
      type: "base",
      name: "commands",
      system: false,
      fields: [
        { id: "fld000000000018", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000019", type: "select", name: "type", values: ["lock", "unlock", "ping", "sync", "grant_time", "pause"], maxSelect: 1, required: true },
        { id: "fld000000000020", type: "json", name: "payload" },        // { minutes, target, ... }
        { id: "fld000000000021", type: "select", name: "status", values: ["pending", "done", "expired"], maxSelect: 1 },
        { id: "fld000000000022", type: "date", name: "expires" },
        { id: "fld000000000023", type: "autodate", name: "created", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_fscmd_dev_status` ON `commands` (`device`, `status`)",
      ],
      listRule: BOTH,
      viewRule: BOTH,
      createRule: PARENT,
      updateRule: KID, // kid app marks done
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // app_usage — daily per-app aggregates (unique per device/pkg/day)
      // ---------------------------------------------------------------
      id: "fs_usg_00000001",
      type: "base",
      name: "app_usage",
      system: false,
      fields: [
        { id: "fld000000000024", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000025", type: "text", name: "package", required: true },
        { id: "fld000000000026", type: "text", name: "day", required: true },  // "YYYY-MM-DD"
        { id: "fld000000000027", type: "number", name: "minutes", min: 0, onlyInt: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX `idx_fsusg_dpd` ON `app_usage` (`device`, `package`, `day`)",
      ],
      listRule: BOTH,
      viewRule: BOTH,
      createRule: KID,
      updateRule: KID,
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // location_updates — appended by kid app, pruned by cron later
      // ---------------------------------------------------------------
      id: "fs_loc_00000001",
      type: "base",
      name: "location_updates",
      system: false,
      fields: [
        { id: "fld000000000028", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000029", type: "number", name: "lat" },
        { id: "fld000000000030", type: "number", name: "lng" },
        { id: "fld000000000031", type: "number", name: "accuracy" },
        { id: "fld000000000032", type: "autodate", name: "created", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_fsloc_dev_created` ON `location_updates` (`device`, `created`)",
      ],
      listRule: BOTH,
      viewRule: BOTH,
      createRule: KID,
      updateRule: "", // immutable
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // events — audit/feed: blocks, tamper, asks, grants...
      // ---------------------------------------------------------------
      id: "fs_evt_00000001",
      type: "base",
      name: "events",
      system: false,
      fields: [
        { id: "fld000000000033", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000034", type: "text", name: "type", required: true },
        { id: "fld000000000035", type: "text", name: "message" },
        { id: "fld000000000036", type: "json", name: "data" },
        { id: "fld000000000037", type: "autodate", name: "created", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_fsevt_dev_created` ON `events` (`device`, `created`)",
      ],
      listRule: PARENT, // parent feed only
      viewRule: PARENT,
      createRule: BOTH, // kid app (tamper, ask_parent) or console (grant_denied...)
      updateRule: "",    // immutable
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // time_grants — bonus minutes, server-authoritative daily total
      // ---------------------------------------------------------------
      id: "fs_grt_00000001",
      type: "base",
      name: "time_grants",
      system: false,
      fields: [
        { id: "fld000000000038", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000039", type: "number", name: "minutes", min: 1, onlyInt: true, required: true },
        { id: "fld000000000040", type: "select", name: "target", values: ["screen", "music"], maxSelect: 1, required: true },
        { id: "fld000000000041", type: "select", name: "source", values: ["console", "parent_pin", "ask_parent", "pairing"], maxSelect: 1 },
        { id: "fld000000000042", type: "text", name: "day", required: true },  // "YYYY-MM-DD" the grant is valid on
        { id: "fld000000000043", type: "autodate", name: "created", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_fsgrt_dev_day` ON `time_grants` (`device`, `day`)",
      ],
      listRule: BOTH,
      viewRule: BOTH,
      createRule: PARENT, // never the kid app itself
      updateRule: "",      // immutable
      deleteRule: PARENT,
    },
    {
      // ---------------------------------------------------------------
      // pairing_codes — 6-digit codes created by the parent console,
      // consumed exactly once by the /api/funkstille/pair hook
      // ---------------------------------------------------------------
      id: "fs_prg_00000001",
      type: "base",
      name: "pairing_codes",
      system: false,
      fields: [
        { id: "fld000000000044", type: "text", name: "code", required: true },
        { id: "fld000000000045", type: "relation", name: "user", collectionId: usersId, cascadeDelete: true, min: 1, maxSelect: 1, required: true },
        { id: "fld000000000046", type: "text", name: "device_name" },
        { id: "fld000000000047", type: "date", name: "expires", required: true },
        { id: "fld000000000048", type: "bool", name: "used" },
        { id: "fld000000000049", type: "date", name: "used_at" },
        { id: "fld000000000050", type: "relation", name: "device", collectionId: DEVICES, cascadeDelete: false, maxSelect: 1 },
        { id: "fld000000000051", type: "autodate", name: "created", onCreate: true, onUpdate: false },
      ],
      indexes: [
        "CREATE INDEX `idx_fsprg_code` ON `pairing_codes` (`code`, `expires`)",
      ],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: "user = @request.auth.id",
      updateRule: "", // hook only
      deleteRule: "user = @request.auth.id",
    },
  ];

  for (const cfg of collections) {
    const collection = new Collection(cfg);
    app.save(collection);
  }
}, (app) => {
  // reverse dependency order (referencing collections first)
  const ids = [
    "fs_prg_00000001", // pairing_codes
    "fs_grt_00000001", // time_grants
    "fs_evt_00000001", // events
    "fs_loc_00000001", // location_updates
    "fs_usg_00000001", // app_usage
    "fs_cmd_00000001", // commands
    "fs_pol_00000001", // policies
    "fs_dev_00000001", // devices
  ];
  for (const id of ids) {
    const collection = app.findCollectionByNameOrId(id);
    app.delete(collection);
  }
});
