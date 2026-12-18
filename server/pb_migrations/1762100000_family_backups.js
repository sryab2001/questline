/// <reference path="../pb_data/types.d.ts" />

// Family sharing: an owner shares one list with another account (by email). The viewer
// can read that list, its items and their checks, nothing else, and can't change them.
// Shares are made through the API (pb_hooks/questline_family.pb.js fills in the viewer).
// Also: nightly local backups, kept for a week, unless backups are already set up.

const OWNER_ONLY = 'owner = @request.auth.id';
const SHARED_LIST = '(@collection.shares.list_id ?= id && @collection.shares.viewer ?= @request.auth.id)';
const SHARED_ITEM = '(@collection.shares.list_id ?= list_id && @collection.shares.viewer ?= @request.auth.id)';
const SHARED_CHECK =
  '(@collection.items.id ?= item_id && @collection.shares.list_id ?= @collection.items.list_id && @collection.shares.viewer ?= @request.auth.id)';

function setRead(app, name, rule) {
  const c = app.findCollectionByNameOrId(name);
  c.listRule = rule;
  c.viewRule = rule;
  app.save(c);
}

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');
    app.save(
      new Collection({
        type: 'base',
        name: 'shares',
        listRule: 'owner = @request.auth.id || viewer = @request.auth.id',
        viewRule: 'owner = @request.auth.id || viewer = @request.auth.id',
        createRule: '@request.auth.id != ""',
        updateRule: null,
        deleteRule: 'owner = @request.auth.id || viewer = @request.auth.id',
        fields: [
          { name: 'owner', type: 'relation', collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
          { name: 'viewer', type: 'relation', collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
          { name: 'list_id', type: 'text', required: true, max: 36 },
          { name: 'list_name', type: 'text', max: 100 },
          { name: 'owner_email', type: 'text', max: 200 },
          { name: 'viewer_email', type: 'text', max: 200 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_shares_viewer ON shares (viewer)', 'CREATE UNIQUE INDEX idx_shares_unique ON shares (owner, list_id, viewer)'],
      }),
    );

    setRead(app, 'lists', `${OWNER_ONLY} || ${SHARED_LIST}`);
    setRead(app, 'items', `${OWNER_ONLY} || ${SHARED_ITEM}`);
    setRead(app, 'checks', `${OWNER_ONLY} || ${SHARED_CHECK}`);

    const s = app.settings();
    if (!s.backups.cron) {
      s.backups.cron = '0 3 * * *';
      s.backups.cronMaxKeep = 7;
      app.save(s);
    }
  },
  (app) => {
    for (const n of ['lists', 'items', 'checks']) setRead(app, n, OWNER_ONLY);
    app.delete(app.findCollectionByNameOrId('shares'));
  },
);
