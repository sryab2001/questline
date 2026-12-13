/// <reference path="../pb_data/types.d.ts" />

// Item colour, icon and aim ("time since" items), and topics for learning items.

const OWNER_ONLY = 'owner = @request.auth.id';

migrate(
  (app) => {
    const items = app.findCollectionByNameOrId('items');
    items.fields.add(new TextField({ name: 'aim', max: 10 }));
    items.fields.add(new TextField({ name: 'color', max: 20 }));
    items.fields.add(new TextField({ name: 'icon', max: 60 }));
    app.save(items);

    const users = app.findCollectionByNameOrId('users');
    app.save(
      new Collection({
        type: 'base',
        name: 'topics',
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
          { name: 'item_id', type: 'text' },
          { name: 'section', type: 'text', max: 200 },
          { name: 'title', type: 'text', max: 300 },
          { name: 'link', type: 'text', max: 2000 },
          { name: 'note', type: 'text', max: 4000 },
          { name: 'done_at', type: 'number', onlyInt: true },
          { name: 'reviewed_at', type: 'number', onlyInt: true },
          { name: 'sort_order', type: 'number', onlyInt: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_topics_owner_updated ON topics (owner, updated)', 'CREATE INDEX idx_topics_owner_item ON topics (owner, item_id)'],
      }),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('topics'));
    const items = app.findCollectionByNameOrId('items');
    ['aim', 'color', 'icon'].forEach((n) => items.fields.removeByName(n));
    app.save(items);
  },
);
