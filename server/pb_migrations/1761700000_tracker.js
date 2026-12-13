/// <reference path="../pb_data/types.d.ts" />

// The simple tracker: lists (home-screen pages), items (habits and meds) and checks
// (one row per check, with its time). The game collections from earlier versions
// are left in place, untouched, so nothing old is lost.

const OWNER_ONLY = 'owner = @request.auth.id';

function syncedCollection(app, name, fields, extraIndexes) {
  const users = app.findCollectionByNameOrId('users');
  return new Collection({
    type: 'base',
    name,
    listRule: OWNER_ONLY,
    viewRule: OWNER_ONLY,
    createRule: '@request.auth.id != "" && owner = @request.auth.id',
    updateRule: `${OWNER_ONLY} && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)`,
    deleteRule: null,
    fields: [
      {
        name: 'id',
        type: 'text',
        system: true,
        primaryKey: true,
        required: true,
        min: 1,
        max: 36,
        pattern: '^[a-z0-9-]+$',
        autogeneratePattern: '[a-z0-9]{15}',
      },
      { name: 'owner', type: 'relation', collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
      { name: 'created_at', type: 'number', onlyInt: true },
      { name: 'updated_at', type: 'number', onlyInt: true },
      { name: 'deleted_at', type: 'number', onlyInt: true },
      ...fields,
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
    indexes: [`CREATE INDEX idx_${name}_owner_updated ON ${name} (owner, updated)`].concat(extraIndexes || []),
  });
}

migrate(
  (app) => {
    app.save(
      syncedCollection(app, 'lists', [
        { name: 'name', type: 'text', max: 200 },
        { name: 'sort_order', type: 'number', onlyInt: true },
      ]),
    );
    app.save(
      syncedCollection(app, 'items', [
        { name: 'list_id', type: 'text' },
        { name: 'name', type: 'text', max: 200 },
        { name: 'note', type: 'text', max: 1000 },
        { name: 'kind', type: 'text' },
        { name: 'target', type: 'number', onlyInt: true },
        { name: 'period', type: 'text' },
        { name: 'days', type: 'text' },
        { name: 'reminders_json', type: 'text', max: 5000 },
        { name: 'start_day', type: 'text' },
        { name: 'archived', type: 'bool' },
        { name: 'sort_order', type: 'number', onlyInt: true },
      ]),
    );
    app.save(
      syncedCollection(
        app,
        'checks',
        [
          { name: 'item_id', type: 'text' },
          { name: 'at', type: 'number', onlyInt: true },
          { name: 'day', type: 'text' },
          { name: 'amount', type: 'number', onlyInt: true },
        ],
        ['CREATE INDEX idx_checks_owner_item_day ON checks (owner, item_id, day)'],
      ),
    );
  },
  (app) => {
    ['checks', 'items', 'lists'].forEach((n) => app.delete(app.findCollectionByNameOrId(n)));
  },
);
