/// <reference path="../pb_data/types.d.ts" />

// Funkstille — installed_apps: add an icon file column.
// The kid app uploads each launcher icon as a small PNG so the console
// can render real icons (files are public — they're just app icons).

migrate((app) => {
  const collection = app.findCollectionByNameOrId("fs_ins_00000001")

  collection.fields.add(new Field({
    id: "fld000000000080",
    system: false,
    name: "icon",
    type: "file",
    required: false,
    presentable: false,
    hidden: false,
    help: "",
    file: {
      maxSelect: 1,
      maxSize: 2097152,
      mimeTypes: ["image/png", "image/webp"],
      thumbs: null,
      protected: false,
    },
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_ins_00000001")
  collection.fields.removeById("fld000000000080")
  return app.save(collection)
})
