/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_pol_00000001")

  // add field
  collection.fields.addAt(14, new Field({
    "help": "",
    "hidden": false,
    "id": "_fake_id_badge_visible_",
    "name": "badge_visible",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_pol_00000001")

  // remove field
  collection.fields.removeById("_fake_id_badge_visible_")

  return app.save(collection)
})
