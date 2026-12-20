/// <reference path="../pb_data/types.d.ts" />

// Funkstille — devices: live usage counters for the console.
// The phone reports its local engine state (screen/music minutes used
// today) with every heartbeat; parents see used + remaining at a glance.

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")

  collection.fields.add(new Field({
    id: "fld000000000090",
    system: false,
    name: "used_day",
    type: "text",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
  }))

  collection.fields.add(new Field({
    id: "fld000000000091",
    system: false,
    name: "used_screen_min",
    type: "number",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
    min: 0,
    max: null,
    onlyInt: true,
  }))

  collection.fields.add(new Field({
    id: "fld000000000092",
    system: false,
    name: "used_music_min",
    type: "number",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
    min: 0,
    max: null,
    onlyInt: true,
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")
  collection.fields.removeById("fld000000000090")
  collection.fields.removeById("fld000000000091")
  collection.fields.removeById("fld000000000092")
  return app.save(collection)
})
