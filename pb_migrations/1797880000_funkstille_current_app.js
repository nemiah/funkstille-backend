/// <reference path="../pb_data/types.d.ts" />

// Funkstille — devices: current_app so the console shows what the kid
// is using right now (live via the devices realtime subscription).

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")

  collection.fields.add(new Field({
    id: "fld000000000095",
    system: false,
    name: "current_app",
    type: "text",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_dev_00000001")
  collection.fields.removeById("fld000000000095")
  return app.save(collection)
})
