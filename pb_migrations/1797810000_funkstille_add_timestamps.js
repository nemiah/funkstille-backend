/// <reference path="../pb_data/types.d.ts" />

// Funkstille — add created/updated autodate fields.
//
// The initial schema migration created devices, policies and app_usage
// without the standard timestamp fields (the admin UI adds them
// automatically, programmatic new Collection() does not), which breaks
// sort=-created requests from the console.

migrate((app) => {
  const targets = [
    {
      collection: "fs_dev_00000001", // devices
      createdId: "fld000000000060",
      updatedId: "fld000000000061",
    },
    {
      collection: "fs_pol_00000001", // policies
      createdId: "fld000000000062",
      updatedId: "fld000000000063",
    },
    {
      collection: "fs_usg_00000001", // app_usage
      createdId: "fld000000000064",
      updatedId: "fld000000000065",
    },
  ]

  for (const t of targets) {
    const collection = app.findCollectionByNameOrId(t.collection)
    collection.fields.add(new Field({
      id: t.createdId,
      type: "autodate",
      name: "created",
      onCreate: true,
      onUpdate: false,
    }))
    collection.fields.add(new Field({
      id: t.updatedId,
      type: "autodate",
      name: "updated",
      onCreate: true,
      onUpdate: true,
    }))
    app.save(collection)
  }
}, (app) => {
  const ids = [
    ["fs_dev_00000001", "fld000000000060", "fld000000000061"],
    ["fs_pol_00000001", "fld000000000062", "fld000000000063"],
    ["fs_usg_00000001", "fld000000000064", "fld000000000065"],
  ]
  for (const [collectionId, createdId, updatedId] of ids) {
    const collection = app.findCollectionByNameOrId(collectionId)
    collection.fields.removeById(createdId)
    collection.fields.removeById(updatedId)
    app.save(collection)
  }
})
