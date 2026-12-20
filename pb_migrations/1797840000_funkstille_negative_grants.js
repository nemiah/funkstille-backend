/// <reference path="../pb_data/types.d.ts" />

// Funkstille — time_grants: allow negative minutes (revoking bonus time).
// Engine semantics: remaining = budget + sum(granted) - used; a negative
// grant simply reduces the day's granted total.

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_grt_00000001")

  collection.fields.removeById("fld000000000039")
  collection.fields.add(new Field({
    id: "fld000000000039",
    system: false,
    name: "minutes",
    type: "number",
    required: true,
    presentable: false,
    hidden: false,
    help: "",
    min: null,
    max: null,
    onlyInt: true,
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_grt_00000001")
  collection.fields.removeById("fld000000000039")
  collection.fields.add(new Field({
    id: "fld000000000039",
    system: false,
    name: "minutes",
    type: "number",
    required: true,
    min: 1,
    max: null,
    onlyInt: true,
  }))
  return app.save(collection)
})
