/// <reference path="../pb_data/types.d.ts" />

// Funkstille — devices: paused_until timestamp so the console can render
// the pause state and toggle the pause button live (phone reports it).

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")

  collection.fields.add(new Field({
    id: "fld000000000081",
    system: false,
    name: "paused_until",
    type: "date",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")
  collection.fields.removeById("fld000000000081")
  return app.save(collection)
})
