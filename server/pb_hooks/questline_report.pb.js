/// <reference path="../pb_data/types.d.ts" />

// Weekly AI summary: the app sends the week's numbers and the server asks the AI
// service to put them into words. The logic lives in questline_report.js; handlers
// run in isolated contexts, so each one loads it with require().

routerAdd(
  'POST',
  '/api/tracker/summary',
  (e) => {
    const report = require(`${__hooks}/questline_report.js`);
    return e.json(200, report.summaryFor(e.auth.id, e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);
