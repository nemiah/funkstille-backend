/// <reference path="../pb_data/types.d.ts" />

// Funkstille — commands: add "ring_stop" to the allowed command types
// (explicit find-my-phone stop; the legacy "ring" stays a toggle for old
// console caches, the new console sends ring_stop to silence a ring).

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_cmd_00000001")

  collection.fields.removeById("fld000000000019")
  collection.fields.add(new Field({
    id: "fld000000000019",
    system: false,
    name: "type",
    type: "select",
    required: true,
    presentable: false,
    hidden: false,
    help: "",
    maxSelect: 1,
    values: ["lock", "unlock", "ping", "sync", "grant_time", "pause", "ring", "ring_stop"],
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_cmd_00000001")
  collection.fields.removeById("fld000000000019")
  collection.fields.add(new Field({
    id: "fld000000000019",
    system: false,
    name: "type",
    type: "select",
    required: true,
    presentable: false,
    hidden: false,
    help: "",
    maxSelect: 1,
    values: ["lock", "unlock", "ping", "sync", "grant_time", "pause", "ring"],
  }))
  return app.save(collection)
})
