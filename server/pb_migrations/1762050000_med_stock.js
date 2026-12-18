/// <reference path="../pb_data/types.d.ts" />

// Med stock on count items: units left (-1 = not tracked), units per check, and when to
// remind about a refill (days left).

migrate(
  (app) => {
    const items = app.findCollectionByNameOrId('items');
    items.fields.add(new NumberField({ name: 'stock' }));
    items.fields.add(new NumberField({ name: 'per_check' }));
    items.fields.add(new NumberField({ name: 'low_days', onlyInt: true }));
    app.save(items);
    // Existing items don't track stock: -1, not 0 ("out of stock").
    app.db().newQuery('UPDATE items SET stock = -1, per_check = 1, low_days = 5').execute();
  },
  (app) => {
    const items = app.findCollectionByNameOrId('items');
    for (const n of ['stock', 'per_check', 'low_days']) items.fields.removeByName(n);
    app.save(items);
  },
);
