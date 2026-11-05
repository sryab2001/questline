/// <reference path="../pb_data/types.d.ts" />

// Recall deck: spaced-repetition cards (Feynman explanations and re-solves).

const OWNER_ONLY = 'owner = @request.auth.id';

function syncedCollection(app, name, fields) {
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
    indexes: [`CREATE INDEX idx_${name}_owner_updated ON ${name} (owner, updated)`],
  });
}

migrate(
  (app) => {
    app.save(
      syncedCollection(app, 'cards', [
        { name: 'kind', type: 'text' },
        { name: 'quest_id', type: 'text' },
        { name: 'group_name', type: 'text' },
        { name: 'prompt', type: 'text', max: 1000 },
        { name: 'criteria_json', type: 'text', max: 10000 },
        { name: 'explanation', type: 'text', max: 10000 },
        { name: 'example', type: 'text', max: 5000 },
        { name: 'gap', type: 'text', max: 5000 },
        { name: 'interval', type: 'number', onlyInt: true },
        { name: 'ease', type: 'number' },
        { name: 'reps', type: 'number', onlyInt: true },
        { name: 'lapses', type: 'number', onlyInt: true },
        { name: 'due', type: 'text' },
      ]),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('cards'));
  },
);
