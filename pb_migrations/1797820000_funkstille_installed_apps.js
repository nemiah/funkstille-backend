/// <reference path="../pb_data/types.d.ts" />

// Funkstille — installed_apps: the kid app syncs its launchable app
// inventory so the console can render the app-list editor with real names.

migrate((app) => {
  const DEVICES = "fs_dev_00000001"

  const collection = new Collection({
    id: "fs_ins_00000001",
    type: "base",
    name: "installed_apps",
    system: false,
    fields: [
      {
        id: "fld000000000070",
        type: "relation",
        name: "device",
        collectionId: DEVICES,
        cascadeDelete: true,
        min: 1,
        maxSelect: 1,
        required: true,
      },
      { id: "fld000000000071", type: "text", name: "package", required: true },
      { id: "fld000000000072", type: "text", name: "label" },
      { id: "fld000000000073", type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_fsins_dev_pkg` ON `installed_apps` (`device`, `package`)",
      "CREATE INDEX `idx_fsins_dev_label` ON `installed_apps` (`device`, `label`)",
    ],
    listRule: "device = @request.auth.id || device.owner = @request.auth.id",
    viewRule: "device = @request.auth.id || device.owner = @request.auth.id",
    createRule: "device = @request.auth.id",
    updateRule: "device = @request.auth.id",
    deleteRule: "device = @request.auth.id",
  })

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("fs_ins_00000001")
  return app.delete(collection)
})
