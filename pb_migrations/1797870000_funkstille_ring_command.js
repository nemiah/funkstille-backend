/// <reference path="../pb_data/types.d.ts" />

// Funkstille — commands: add "ring" to the allowed command types
// (find-my-phone: play a loud alarm on the kid device).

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
    values: ["lock", "unlock", "ping", "sync", "grant_time", "pause", "ring"],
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
    values: ["lock", "unlock", "ping", "sync", "grant_time", "pause"],
  }))
  return app.save(collection)
})
