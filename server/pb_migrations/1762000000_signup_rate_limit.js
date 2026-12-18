/// <reference path="../pb_data/types.d.ts" />

// Rate-limit invite-code sign-up: 5 attempts per IP per 10 minutes. If rate limiting
// was off, only this rule is turned on, so sync (many quick writes) isn't throttled.

const LABEL = 'POST /api/questline/signup';

migrate(
  (app) => {
    const s = app.settings();
    const rule = { label: LABEL, maxRequests: 5, duration: 600, audience: '' };
    const rules = s.rateLimits.enabled ? s.rateLimits.rules.filter((r) => r.label !== LABEL) : [];
    rules.push(rule);
    s.rateLimits.rules = rules;
    s.rateLimits.enabled = true;
    app.save(s);
  },
  (app) => {
    const s = app.settings();
    s.rateLimits.rules = s.rateLimits.rules.filter((r) => r.label !== LABEL);
    if (!s.rateLimits.rules.length) s.rateLimits.enabled = false;
    app.save(s);
  },
);
