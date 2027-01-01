/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_pol_00000001")

  // add field
  collection.fields.addAt(15, new Field({
    "help": "",
    "hidden": false,
    "id": "_fake_id_badge_position_",
    "maxSelect": 1,
    "name": "badge_position",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "top_left",
      "top_center",
      "top_right",
      "bottom_left",
      "bottom_center",
      "bottom_right"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_pol_00000001")

  // remove field
  collection.fields.removeById("_fake_id_badge_position_")

  return app.save(collection)
})
