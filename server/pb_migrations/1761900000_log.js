/// <reference path="../pb_data/types.d.ts" />

// Log pages: a done list of things you did (entries), with tags, and the evening nudge setting.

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
    const lists = app.findCollectionByNameOrId('lists');
    lists.fields.add(new TextField({ name: 'kind', max: 20 }));
    app.save(lists);

    const settings = app.findCollectionByNameOrId('settings');
    settings.fields.add(new TextField({ name: 'log_nudge_at', max: 5 }));
    app.save(settings);

    app.save(
      syncedCollection(app, 'tags', [
        { name: 'name', type: 'text', max: 100 },
        { name: 'color', type: 'text', max: 20 },
        { name: 'sort_order', type: 'number', onlyInt: true },
      ]),
    );
    app.save(
      syncedCollection(
        app,
        'entries',
        [
          { name: 'list_id', type: 'text' },
          { name: 'at', type: 'number', onlyInt: true },
          { name: 'day', type: 'text' },
          { name: 'text', type: 'text', max: 300 },
          { name: 'tag_id', type: 'text' },
          { name: 'amount', type: 'number' },
          { name: 'unit', type: 'text', max: 20 },
          { name: 'note', type: 'text', max: 4000 },
        ],
        ['CREATE INDEX idx_entries_owner_day ON entries (owner, day)'],
      ),
    );
  },
  (app) => {
    ['entries', 'tags'].forEach((n) => app.delete(app.findCollectionByNameOrId(n)));
    const lists = app.findCollectionByNameOrId('lists');
    lists.fields.removeByName('kind');
    app.save(lists);
    const settings = app.findCollectionByNameOrId('settings');
    settings.fields.removeByName('log_nudge_at');
    app.save(settings);
  },
);
